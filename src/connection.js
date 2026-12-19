// -----------------------------------------------------------------------------
// Connection to the meter: opens the dongle, joins the meter's Wi-SUN network
// (the slow part, up to about a minute) and reads the measurements. The session
// is kept between reads and rebuilt from scratch after any failure.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import {
  EPC,
  buildGetFrame,
  decodeCoefficient,
  decodeCurrents,
  decodeEnergy,
  decodeEnergyUnit,
  decodePower,
  decodeSerial,
  parseFrame,
} from './echonet.js';
import { openSerialPort } from './serial.js';
import { WiSunDongle } from './wisun.js';

const logger = createLogger({ name: 'connection' });

/**
 * @param {{ openPort?: (path: string) => Promise<object> }} [options]
 *   `openPort` is replaced by a scripted port in the tests.
 */
export function createConnection({ openPort = openSerialPort } = {}) {
  let session = null;
  let tid = 0;
  // Serialises the reads: the dongle handles one conversation at a time.
  let queue = Promise.resolve();

  async function request(current, epcs) {
    tid = (tid + 1) & 0xffff;
    const expected = tid;
    const answer = await current.dongle.exchange(
      current.ipv6,
      buildGetFrame(expected, epcs),
      (payload) => parseFrame(payload)?.tid === expected,
    );
    const frame = parseFrame(answer);
    if (!frame.ok) {
      // SNA: the meter refuses some properties; keep what it did answer.
      logger.warn('The meter refused some properties');
    }
    return frame.properties;
  }

  async function open(config) {
    const port = await openPort(config.serial_port);
    const dongle = new WiSunDongle(port);
    try {
      await dongle.init({ routeBId: config.route_b_id, routeBPassword: config.route_b_password });
      logger.info('Scanning for the smart meter...');
      const pan = await dongle.scan();
      const ipv6 = await dongle.join(pan);
      const current = { dongle, ipv6, key: sessionKey(config) };
      const fixed = await request(current, [EPC.SERIAL_NUMBER, EPC.ENERGY_UNIT, EPC.COEFFICIENT]);
      current.serial = decodeSerial(fixed.get(EPC.SERIAL_NUMBER));
      current.unit = decodeEnergyUnit(fixed.get(EPC.ENERGY_UNIT));
      current.coefficient = decodeCoefficient(fixed.get(EPC.COEFFICIENT));
      if (!current.serial) {
        throw new Error('The meter did not give its serial number');
      }
      return current;
    } catch (error) {
      dongle.close();
      throw error;
    }
  }

  function sessionKey(config) {
    return [config.serial_port, config.route_b_id, config.route_b_password].join('\n');
  }

  function drop() {
    session?.dongle.close();
    session = null;
  }

  async function readOnce(config) {
    if (session && session.key !== sessionKey(config)) {
      drop();
    }
    try {
      session ??= await open(config);
      const properties = await request(session, [
        EPC.INSTANTANEOUS_POWER,
        EPC.CUMULATIVE_ENERGY,
        EPC.INSTANTANEOUS_CURRENT,
      ]);
      const currents = decodeCurrents(properties.get(EPC.INSTANTANEOUS_CURRENT));
      return {
        serial: session.serial,
        power: decodePower(properties.get(EPC.INSTANTANEOUS_POWER)),
        energy: decodeEnergy(
          properties.get(EPC.CUMULATIVE_ENERGY),
          session.unit,
          session.coefficient,
        ),
        currentR: currents?.r ?? null,
        currentT: currents?.t ?? null,
      };
    } catch (error) {
      drop();
      throw error;
    }
  }

  return {
    /** Read the meter: { serial, power (W), energy (kWh), currentR, currentT (A) }. */
    read(config) {
      const run = queue.then(() => readOnce(config));
      queue = run.catch(() => {});
      return run;
    },
    close() {
      drop();
    },
  };
}
