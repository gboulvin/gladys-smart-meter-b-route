import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { buildDevice } from '../src/devices/smartMeter.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { createService, TRIGGERS } from '../src/service.js';
import { METER } from './helpers.js';

const credentials = { route_b_id: 'A'.repeat(32), route_b_password: 'P'.repeat(12) };

// A connection whose answers the test controls.
function scriptedConnection(readings) {
  return {
    read: async () => {
      const next = readings.shift();
      if (next instanceof Error) throw next;
      return next;
    },
    close() {},
  };
}

const reading = (power) => ({
  serial: METER.serial,
  power,
  energy: 10,
  currentR: 2,
  currentT: null,
});

async function setup(readings, extra = {}) {
  const gladys = createFakeGladys();
  await gladys.connect();
  const service = createService({ connection: scriptedConnection(readings) });
  const config = normalizeConfig({ ...credentials, ...extra });
  return { gladys, service, config };
}

test('the device is valid and its features carry every NOT NULL column', () => {
  const gladys = createFakeGladys();
  const device = buildDevice(gladys, METER.serial);
  assert.match(device.external_id, /smart_meter/);
  for (const feature of device.features) {
    for (const key of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
      assert.notEqual(feature[key], undefined, `${feature.external_id}.${key}`);
    }
  }
});

test('a read publishes the device and its states, skipping missing values', async () => {
  const { gladys, service, config } = await setup([reading(300)]);
  await service.refresh(gladys, config);
  const published = gladys.fake.states ?? gladys.fake.deviceStates;
  assert.ok(published, 'the fake keeps the published states');
  const values = Object.values(published).map((s) => (typeof s === 'object' ? s.state : s));
  assert.ok(values.includes(300));
  assert.equal(service.state.serial, METER.serial);
  assert.equal(service.state.failures, 0);
});

test('power_threshold_exceeded fires on the crossing only', async () => {
  const { gladys, service, config } = await setup(
    [reading(100), reading(900), reading(950), reading(50), reading(900)],
    {
      power_threshold: 500,
    },
  );
  const fired = [];
  gladys.publishSceneEvent = async (key, data) => fired.push([key, data]);
  for (let i = 0; i < 5; i += 1) await service.refresh(gladys, config);
  assert.equal(fired.length, 2);
  assert.equal(fired[0][0], TRIGGERS.POWER_THRESHOLD_EXCEEDED);
  assert.equal(fired[0][1].power, 900);
  assert.equal(fired[0][1].threshold, 500);
});

test('a threshold of 0 disables the trigger', async () => {
  const { gladys, service, config } = await setup([reading(90000)]);
  const fired = [];
  gladys.publishSceneEvent = async (key) => fired.push(key);
  await service.refresh(gladys, config);
  assert.deepEqual(fired, []);
});

test('meter_offline fires once per outage, and again after a recovery', async () => {
  const failure = () => new Error('timeout');
  const { gladys, service, config } = await setup([
    reading(10),
    failure(),
    failure(),
    failure(),
    failure(),
    reading(10),
    failure(),
    failure(),
    failure(),
  ]);
  const fired = [];
  gladys.publishSceneEvent = async (key, data) => fired.push([key, data]);
  for (let i = 0; i < 9; i += 1) await service.refresh(gladys, config).catch(() => {});
  assert.equal(fired.length, 2);
  assert.equal(fired[0][0], TRIGGERS.METER_OFFLINE);
  assert.equal(fired[0][1].failures, 3);
});

test('without credentials nothing is read', async () => {
  const gladys = createFakeGladys();
  const service = createService({ connection: scriptedConnection([reading(1)]) });
  const config = normalizeConfig();
  await assert.rejects(service.refresh(gladys, config), /Route B/);
  assert.equal(await service.poll(gladys, config), false);
});

test('poll honors the refresh interval', async () => {
  const { gladys, service, config } = await setup([reading(1), reading(2)], {
    poll_frequency: 300,
  });
  assert.equal(await service.poll(gladys, config, 1_000_000), true);
  assert.equal(await service.poll(gladys, config, 1_000_000 + 60_000), false);
  assert.equal(await service.poll(gladys, config, 1_000_000 + 300_000), true);
});

test('the read_meter_now scene action returns the power and energy', async () => {
  const { gladys, service, config } = await setup([reading(321)]);
  const outputs = await SCENE_ACTIONS.read_meter_now(gladys, { fields: {}, service, config });
  assert.deepEqual(outputs, { power: 321, energy: 10 });
});

test('the read_meter_now scene action fails when the meter cannot be read', async () => {
  const { gladys, service, config } = await setup([new Error('timeout')]);
  await assert.rejects(
    SCENE_ACTIONS.read_meter_now(gladys, { fields: {}, service, config }),
    /timeout/,
  );
});
