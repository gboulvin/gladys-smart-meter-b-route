// Scripted Wi-SUN dongle for the tests: answers the SK commands like a
// BP35A1 would, and the ECHONET Lite Get requests like a smart meter.
import { EPC, parseFrame } from '../src/echonet.js';

const IPV6 = 'FE80:0000:0000:0000:021D:1290:0003:C890';

export const METER = {
  serial: '0123456789AB',
  power: 450,
  energy: 12345, // raw EPC 0xE0, unit 0.1 kWh below
  currents: Buffer.from([0x00, 0x1e, 0x00, 0x0a]), // 3.0 A and 1.0 A
};

const be32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeInt32BE(n);
  return b;
};

const PROPERTIES = (meter) => ({
  [EPC.SERIAL_NUMBER]: Buffer.from(meter.serial, 'latin1'),
  [EPC.ENERGY_UNIT]: Buffer.from([0x01]),
  [EPC.COEFFICIENT]: be32(1),
  [EPC.INSTANTANEOUS_POWER]: be32(meter.power),
  [EPC.CUMULATIVE_ENERGY]: be32(meter.energy),
  [EPC.INSTANTANEOUS_CURRENT]: meter.currents,
});

function response(tid, props) {
  const body = [];
  for (const [epc, data] of Object.entries(props)) {
    body.push(Number(epc), data.length, ...data);
  }
  return Buffer.from([
    0x10,
    0x81,
    tid >> 8,
    tid & 0xff,
    0x02,
    0x88,
    0x01,
    0x05,
    0xff,
    0x01,
    0x72,
    Object.keys(props).length,
    ...body,
  ]);
}

/**
 * @param {{ meter?: object, joinFails?: boolean, silent?: boolean }} [options]
 *   `silent`: the meter never answers a Get.
 */
export function createFakePort({ meter = METER, joinFails = false, silent = false } = {}) {
  let listener = () => {};
  const sent = [];
  const emit = (...lines) => listener(Buffer.from(lines.map((l) => `${l}\r\n`).join(''), 'latin1'));
  const port = {
    sent,
    closed: false,
    onData: (cb) => {
      listener = cb;
    },
    close() {
      port.closed = true;
    },
    write(data) {
      const text = Buffer.isBuffer(data) ? data.toString('latin1') : data;
      const command = text.split(' ')[0].trim();
      sent.push(text);
      setImmediate(() => {
        if (command === 'SKSCAN') {
          emit(
            'OK',
            'EVENT 20 FE80::1 0',
            'EPANDESC',
            '  Channel:3B',
            '  Channel Page:09',
            '  Pan ID:8888',
            '  Addr:001D129000000001',
            '  LQI:E1',
            '  PairID:AABBCCDD',
            'EVENT 22 FE80::1 0',
          );
        } else if (command === 'SKLL64') {
          emit(IPV6);
        } else if (command === 'SKJOIN') {
          emit('OK', joinFails ? 'EVENT 24 FE80::1 0' : 'EVENT 25 FE80::1 0');
        } else if (command === 'SKSENDTO') {
          emit('OK');
          if (!silent) {
            const frame = parseRequest(Buffer.isBuffer(data) ? data : Buffer.from(data, 'latin1'));
            const props = PROPERTIES(meter);
            const answer = {};
            for (const epc of frame.epcs) answer[epc] = props[epc];
            const hex = response(frame.tid, answer).toString('hex').toUpperCase();
            emit(`ERXUDP ${IPV6} FE80::2 0E1A 0E1A 001D129000000001 1 ${hex.length / 2} ${hex}`);
          }
        } else {
          emit('OK');
        }
      });
    },
  };
  return port;
}

// The Get frame is the binary tail after "SKSENDTO 1 <ip> 0E1A 1 0 <len> ".
function parseRequest(buffer) {
  const frame = buffer.subarray(buffer.length - lengthOfFrame(buffer));
  const epcs = [];
  for (let i = 0; i < frame[11]; i += 1) epcs.push(frame[12 + i * 2]);
  return { tid: (frame[2] << 8) | frame[3], epcs };
}

function lengthOfFrame(buffer) {
  const head = buffer.toString('latin1').split(' ');
  return parseInt(head[6], 16);
}

export { parseFrame };
