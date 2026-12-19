import { test } from 'node:test';
import assert from 'node:assert/strict';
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
} from '../src/echonet.js';

test('a Get frame targets the meter object with one property per EPC', () => {
  const frame = buildGetFrame(0x0102, [EPC.INSTANTANEOUS_POWER, EPC.CUMULATIVE_ENERGY]);
  assert.equal(frame.toString('hex'), '1081010205ff010288016202' + 'e700' + 'e000');
});

test('a well-formed response is decoded', () => {
  const frame = Buffer.from(
    '108100010288 0105ff01 72 02 e704000001c2 8d0430313233'.replace(/ /g, ''),
    'hex',
  );
  const parsed = parseFrame(frame);
  assert.equal(parsed.tid, 1);
  assert.equal(parsed.ok, true);
  assert.equal(decodePower(parsed.properties.get(EPC.INSTANTANEOUS_POWER)), 450);
  assert.equal(decodeSerial(parsed.properties.get(EPC.SERIAL_NUMBER)), '0123');
});

test('a Get_SNA is flagged, and a foreign frame is ignored', () => {
  const sna = Buffer.from('108100010288 0105ff01 52 01 e700'.replace(/ /g, ''), 'hex');
  assert.equal(parseFrame(sna).ok, false);
  const foreign = Buffer.from('108100010130 0105ff01 72 00'.replace(/ /g, ''), 'hex');
  assert.equal(parseFrame(foreign), null);
  assert.equal(parseFrame(Buffer.from('1081', 'hex')), null);
});

test('power: signed watts, null when invalid', () => {
  assert.equal(decodePower(Buffer.from('fffffff6', 'hex')), -10);
  assert.equal(decodePower(Buffer.from('7fffffff', 'hex')), null);
  assert.equal(decodePower(undefined), null);
});

test('currents: tenths of ampere, null for an unavailable phase', () => {
  assert.deepEqual(decodeCurrents(Buffer.from('001e000a', 'hex')), { r: 3, t: 1 });
  assert.deepEqual(decodeCurrents(Buffer.from('001e7ffe', 'hex')), { r: 3, t: null });
});

test('energy: raw x coefficient x unit, with a clean rounding', () => {
  assert.equal(decodeEnergyUnit(Buffer.from([0x01])), 0.1);
  assert.equal(decodeEnergyUnit(Buffer.from([0x0c])), 1000);
  assert.equal(decodeEnergyUnit(Buffer.from([0x77])), null);
  assert.equal(decodeCoefficient(undefined), 1);
  assert.equal(decodeCoefficient(Buffer.from('0000000a', 'hex')), 10);
  assert.equal(decodeEnergy(Buffer.from('00000003', 'hex'), 0.1, 1), 0.3);
  assert.equal(decodeEnergy(Buffer.from('00003039', 'hex'), 0.1, 2), 2469);
  assert.equal(decodeEnergy(Buffer.from('ffffffff', 'hex'), 0.1, 1), null);
  assert.equal(decodeEnergy(Buffer.from('00000003', 'hex'), null, 1), null);
});

test('serial: padding bytes are dropped', () => {
  assert.equal(decodeSerial(Buffer.from('00414243', 'hex')), 'ABC');
  assert.equal(decodeSerial(Buffer.alloc(0)), null);
});
