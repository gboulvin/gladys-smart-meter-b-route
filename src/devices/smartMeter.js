// -----------------------------------------------------------------------------
// Device type: SMART METER. One device per meter, identified by the meter's own
// serial number (EPC 0x8D) so its external id never changes.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'smart_meter';

// Feature keys: stored by Gladys, never rename them.
export const FEATURE = {
  POWER: 'power',
  ENERGY: 'energy',
  CURRENT_R: 'current_r',
  CURRENT_T: 'current_t',
};

export function deviceExternalId(gladys, serial) {
  return gladys.externalIds(DEVICE_TYPE, serial).device;
}

export function featureExternalId(gladys, serial, key) {
  return gladys.externalIds(DEVICE_TYPE, serial).feature(key);
}

export function buildDevice(gladys, serial) {
  const ids = gladys.externalIds(DEVICE_TYPE, serial);
  const sensor = (key, name, type, unit, max) => ({
    name,
    external_id: ids.feature(key),
    category: DEVICE_FEATURE_CATEGORIES.ENERGY_SENSOR,
    type,
    unit,
    min: 0,
    max,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  });
  return {
    name: 'Smart Meter B Route',
    external_id: ids.device,
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      sensor(
        FEATURE.POWER,
        'Instantaneous power',
        DEVICE_FEATURE_TYPES.ENERGY_SENSOR.POWER,
        DEVICE_FEATURE_UNITS.WATT,
        100000,
      ),
      sensor(
        FEATURE.ENERGY,
        'Cumulative energy',
        DEVICE_FEATURE_TYPES.ENERGY_SENSOR.ENERGY,
        DEVICE_FEATURE_UNITS.KILOWATT_HOUR,
        99999999,
      ),
      sensor(
        FEATURE.CURRENT_R,
        'Current (R phase)',
        DEVICE_FEATURE_TYPES.ENERGY_SENSOR.CURRENT,
        DEVICE_FEATURE_UNITS.AMPERE,
        1000,
      ),
      sensor(
        FEATURE.CURRENT_T,
        'Current (T phase)',
        DEVICE_FEATURE_TYPES.ENERGY_SENSOR.CURRENT,
        DEVICE_FEATURE_UNITS.AMPERE,
        1000,
      ),
    ],
  };
}

/** The states to publish for a reading: only the values the meter gave. */
export function buildStates(gladys, reading) {
  const entries = [
    [FEATURE.POWER, reading.power],
    [FEATURE.ENERGY, reading.energy],
    [FEATURE.CURRENT_R, reading.currentR],
    [FEATURE.CURRENT_T, reading.currentT],
  ];
  return entries
    .filter(([, value]) => value !== null && value !== undefined)
    .map(([key, state]) => ({
      device_feature_external_id: featureExternalId(gladys, reading.serial, key),
      state,
    }));
}
