import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConnection } from '../src/connection.js';
import { normalizeConfig } from '../src/config.js';
import { parsePan, WiSunError } from '../src/wisun.js';
import { METER, createFakePort } from './helpers.js';

const config = normalizeConfig({ route_b_id: 'A'.repeat(32), route_b_password: 'P'.repeat(12) });

test('a read joins the meter, then returns the measurements', async () => {
  const port = createFakePort();
  const connection = createConnection({ openPort: async () => port });
  const reading = await connection.read(config);
  assert.deepEqual(reading, {
    serial: METER.serial,
    power: 450,
    energy: 1234.5,
    currentR: 3,
    currentT: 1,
  });
  const commands = port.sent.map((line) => line.split(' ')[0].trim());
  assert.ok(commands.includes('SKSETPWD') && commands.includes('SKSETRBID'));
  assert.ok(commands.indexOf('SKSCAN') < commands.indexOf('SKJOIN'));
  assert.ok(port.sent.some((line) => line.startsWith(`SKSETRBID ${'A'.repeat(32)}`)));
  assert.ok(port.sent.some((line) => line.startsWith(`SKSETPWD C ${'P'.repeat(12)}`)));
  connection.close();
  assert.equal(port.closed, true);
});

test('the session is reused by the next reads', async () => {
  let opened = 0;
  const connection = createConnection({
    openPort: async () => {
      opened += 1;
      return createFakePort();
    },
  });
  await connection.read(config);
  await connection.read(config);
  assert.equal(opened, 1);
  connection.close();
});

test('a refused join fails and the next read starts over', async () => {
  const ports = [createFakePort({ joinFails: true }), createFakePort()];
  const connection = createConnection({ openPort: async () => ports.shift() });
  await assert.rejects(connection.read(config), /refused the Route B ID/);
  const reading = await connection.read(config);
  assert.equal(reading.serial, METER.serial);
  connection.close();
});

test('a port that cannot be opened is reported', async () => {
  const connection = createConnection({
    openPort: async () => {
      throw new Error('Cannot configure /dev/ttyUSB0');
    },
  });
  await assert.rejects(connection.read(config), /Cannot configure/);
});

test('parsePan needs channel, pan id and address', () => {
  assert.deepEqual(parsePan(['  Channel:3B', '  Pan ID:8888', '  Addr:AA']), {
    channel: '3B',
    panId: '8888',
    addr: 'AA',
  });
  assert.throws(() => parsePan(['EVENT 22']), WiSunError);
});
