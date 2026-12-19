// -----------------------------------------------------------------------------
// Wi-SUN dongle driver (ROHM BP35A1 / RL7023 "SK" command set, ASCII mode).
//
// The dongle is reached through a `port`: { write(data), onData(callback),
// close() }. The real one is src/serial.js; the tests script a fake one, so
// nothing here depends on hardware. Details that vary between dongle firmwares
// (BP35C2...) are the likeliest thing to adjust on real equipment.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'wisun' });

const COMMAND_TIMEOUT_MS = 10_000;
const SCAN_TIMEOUT_MS = 90_000;
const JOIN_TIMEOUT_MS = 60_000;
const REPLY_TIMEOUT_MS = 15_000;

// ECHONET Lite UDP port, in hexadecimal for SKSENDTO.
const ECHONET_PORT = '0E1A';

export class WiSunError extends Error {}

export class WiSunDongle {
  /** @param {{ write(data: string | Buffer): void, onData(cb: (chunk: Buffer) => void): void, close(): void }} port */
  constructor(port) {
    this.port = port;
    this.buffer = '';
    this.waiters = new Set();
    port.onData((chunk) => this.#onChunk(chunk));
  }

  #onChunk(chunk) {
    this.buffer += chunk.toString('latin1');
    let index = this.buffer.indexOf('\n');
    while (index >= 0) {
      const line = this.buffer.slice(0, index).replace(/\r$/, '');
      this.buffer = this.buffer.slice(index + 1);
      if (line.length > 0) {
        for (const waiter of [...this.waiters]) {
          waiter.feed(line);
        }
      }
      index = this.buffer.indexOf('\n');
    }
  }

  /**
   * Collect lines until `isEnd(line)` returns true. A line starting with FAIL
   * ends the wait with an error. Always register the wait BEFORE writing the
   * command, so a fast answer is never missed.
   */
  #waitFor(isEnd, timeoutMs, what, { failOnFail = true } = {}) {
    return new Promise((resolve, reject) => {
      const lines = [];
      const waiter = {
        feed: (line) => {
          lines.push(line);
          if (failOnFail && line.startsWith('FAIL')) {
            done(new WiSunError(`${what}: ${line}`));
          } else if (isEnd(line, lines)) {
            done(null, lines);
          }
        },
      };
      const timer = setTimeout(() => done(new WiSunError(`${what}: timeout`)), timeoutMs);
      const done = (error, result) => {
        clearTimeout(timer);
        this.waiters.delete(waiter);
        if (error) {
          reject(error);
        } else {
          resolve(result);
        }
      };
      this.waiters.add(waiter);
    });
  }

  /** Send a command line and wait for its OK. */
  async command(line, timeoutMs = COMMAND_TIMEOUT_MS) {
    const reply = this.#waitFor((l) => l === 'OK', timeoutMs, line.split(' ')[0]);
    this.port.write(`${line}\r\n`);
    return reply;
  }

  /** Prepare the dongle: no echo, ASCII output, Route B credentials. */
  async init({ routeBId, routeBPassword }) {
    // Echo off is best effort: a firmware without S.FE answers FAIL.
    await this.command('SKSREG SFE 0').catch(() => {});
    await this.command(
      `SKSETPWD ${routeBPassword.length.toString(16).toUpperCase()} ${routeBPassword}`,
    );
    await this.command(`SKSETRBID ${routeBId}`);
  }

  /** Scan the channels for the meter's PAN: resolves { channel, panId, addr }. */
  async scan() {
    const pending = this.#waitFor((l) => l.startsWith('EVENT 22'), SCAN_TIMEOUT_MS, 'SKSCAN');
    this.port.write('SKSCAN 2 FFFFFFFF 6\r\n');
    const lines = await pending;
    return parsePan(lines);
  }

  /** Join the PAN found by the scan. Resolves the meter's IPv6 address. */
  async join({ channel, panId, addr }) {
    await this.command(`SKSREG S2 ${channel}`);
    await this.command(`SKSREG S3 ${panId}`);
    const ipv6 = await this.#ipv6Of(addr);
    const pending = this.#waitFor(
      (l) => l.startsWith('EVENT 25') || l.startsWith('EVENT 24'),
      JOIN_TIMEOUT_MS,
      'SKJOIN',
    );
    this.port.write(`SKJOIN ${ipv6}\r\n`);
    const lines = await pending;
    if (lines.some((l) => l.startsWith('EVENT 24'))) {
      throw new WiSunError('SKJOIN: the meter refused the Route B ID or password');
    }
    return ipv6;
  }

  async #ipv6Of(addr) {
    const pending = this.#waitFor(
      (l) => /^[0-9A-F]{4}(:[0-9A-F]{4}){7}$/i.test(l),
      COMMAND_TIMEOUT_MS,
      'SKLL64',
    );
    this.port.write(`SKLL64 ${addr}\r\n`);
    const lines = await pending;
    return lines[lines.length - 1];
  }

  /**
   * Send an ECHONET Lite frame and resolve the payload (Buffer) of the first
   * answer `accept` approves: the meter also pushes unrelated notifications.
   */
  async exchange(ipv6, frame, accept = () => true) {
    const length = frame.length.toString(16).toUpperCase().padStart(4, '0');
    const pending = this.#waitFor(
      (l) => l.startsWith('ERXUDP') && accept(erxudpPayload(l) ?? Buffer.alloc(0)),
      REPLY_TIMEOUT_MS,
      'ERXUDP',
    );
    this.port.write(
      Buffer.concat([Buffer.from(`SKSENDTO 1 ${ipv6} ${ECHONET_PORT} 1 0 ${length} `), frame]),
    );
    const lines = await pending;
    return erxudpPayload(lines[lines.length - 1]);
  }

  close() {
    try {
      this.port.close();
    } catch (error) {
      logger.debug(`close failed: ${error.message}`);
    }
  }
}

/** Extract the PAN description from the lines of a scan. */
export function parsePan(lines) {
  const value = (name) => {
    const line = lines.find((l) => l.trim().startsWith(`${name}:`));
    return line ? line.trim().slice(name.length + 1) : null;
  };
  const channel = value('Channel');
  const panId = value('Pan ID');
  const addr = value('Addr');
  if (!channel || !panId || !addr) {
    throw new WiSunError('SKSCAN: no smart meter found (check the Route B ID and the antenna)');
  }
  return { channel, panId, addr };
}

// ERXUDP <sender> <dest> <rport> <lport> <senderlla> <secured> <len> <data hex>
function erxudpPayload(line) {
  const data = line.split(' ')[8];
  return data && /^([0-9A-F]{2})+$/i.test(data) ? Buffer.from(data, 'hex') : null;
}
