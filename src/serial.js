// -----------------------------------------------------------------------------
// Serial port access without a native module: the Alpine image ships `stty`
// (busybox), which puts the tty in raw mode; the port is then a plain file.
// The device must be exposed to the container and readable by the `node` user.
// -----------------------------------------------------------------------------

import { execFile } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);

const BAUD_RATE = '115200';

/**
 * Open a serial port at 115200 baud, 8N1, raw.
 * @param {string} path e.g. /dev/ttyUSB0
 * @returns {Promise<{ write(data: string | Buffer): void, onData(cb: (chunk: Buffer) => void): void, close(): void }>}
 */
export async function openSerialPort(path) {
  try {
    await run('stty', [
      '-F',
      path,
      BAUD_RATE,
      'raw',
      '-echo',
      '-crtscts',
      'cs8',
      '-cstopb',
      '-parenb',
    ]);
  } catch (error) {
    throw new Error(`Cannot configure ${path}: ${error.stderr?.trim() || error.message}`, {
      cause: error,
    });
  }
  const input = createReadStream(path);
  const output = createWriteStream(path);
  return {
    write: (data) => output.write(data),
    onData: (callback) => input.on('data', callback),
    close: () => {
      input.destroy();
      output.destroy();
    },
  };
}
