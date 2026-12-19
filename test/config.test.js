import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, hasCredentials, normalizeConfig } from '../src/config.js';

test('defaults apply to an empty config', () => {
  const config = normalizeConfig();
  assert.equal(config.serial_port, DEFAULT_CONFIG.serial_port);
  assert.equal(config.poll_frequency, 60);
  assert.equal(hasCredentials(config), false);
});

test('values from a form are coerced and bounded', () => {
  const config = normalizeConfig({
    serial_port: ' /dev/ttyACM0 ',
    route_b_id: ' id ',
    route_b_password: 'pw',
    poll_frequency: '10',
    power_threshold: '-5',
  });
  assert.equal(config.serial_port, '/dev/ttyACM0');
  assert.equal(config.route_b_id, 'id');
  assert.equal(config.poll_frequency, 60, 'Gladys cannot poll faster than a minute');
  assert.equal(config.power_threshold, 0);
  assert.equal(hasCredentials(config), true);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 60);
});
