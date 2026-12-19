import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { buildDevice } from '../src/devices/smartMeter.js';
import { createService } from '../src/service.js';
import { METER_STATUS_WIDGET, READ_NOW_ACTION, WIDGETS } from '../src/widgets.js';
import { METER } from './helpers.js';

const widget = WIDGETS[METER_STATUS_WIDGET];
const config = normalizeConfig({ route_b_id: 'A'.repeat(32), route_b_password: 'P'.repeat(12) });
const read = async () => ({
  serial: METER.serial,
  power: 200,
  energy: 5,
  currentR: 1,
  currentT: null,
});

async function setup(connection = { read, close() {} }) {
  const gladys = createFakeGladys();
  await gladys.connect();
  return { gladys, service: createService({ connection }) };
}

const content = (gladys, service, cfg = config) =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', service, config: cfg });

test('the content is valid before the first read, with no live tile', async () => {
  const { gladys, service } = await setup();
  const result = await content(gladys, service);
  assert.deepEqual(validateWidgetContent(result), []);
  assert.equal(result.components.filter((c) => c.device_feature).length, 0);
});

test('after a read, the live tiles reference published features', async () => {
  const { gladys, service } = await setup();
  await service.refresh(gladys, config);
  const result = await content(gladys, service);
  assert.deepEqual(validateWidgetContent(result), []);
  const ids = new Set(buildDevice(gladys, METER.serial).features.map((f) => f.external_id));
  const tiles = result.components.filter((c) => c.device_feature);
  assert.equal(tiles.length, 2);
  for (const tile of tiles) assert.ok(ids.has(tile.device_feature));
});

test('a failing meter shows in the status list', async () => {
  const { gladys, service } = await setup({
    read: async () => {
      throw new Error('timeout');
    },
    close() {},
  });
  await service.refresh(gladys, config).catch(() => {});
  const status = (await content(gladys, service)).components.find((c) => c.type === 'status');
  assert.equal(status.items[0].color, 'warning');
  const unconfigured = (await content(gladys, service, normalizeConfig())).components.find(
    (c) => c.type === 'status',
  );
  assert.equal(unconfigured.items[0].color, 'warning');
});

test('the read button reads the meter and answers a short toast', async () => {
  const { gladys, service } = await setup();
  const buttons = (await content(gladys, service)).components.filter((c) => c.type === 'button');
  assert.equal(buttons[0].action.key, READ_NOW_ACTION);
  const toast = await widget.action(gladys, {
    actionKey: READ_NOW_ACTION,
    params: {},
    settings: {},
    service,
    config,
  });
  assert.match(toast.en, /200 W/);
  assert.equal(service.state.reading.power, 200);
});

test('an unknown widget action is refused', async () => {
  const { gladys, service } = await setup();
  await assert.rejects(
    widget.action(gladys, { actionKey: 'nope', service, config }),
    /Unknown widget action/,
  );
});
