// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. This module provides the defaults and normalizes the object
// received from the SDK, so the rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  serial_port: '/dev/ttyUSB0',
  // Seconds between two reads. Gladys polls at most once a minute: slower
  // intervals are applied by skipping polls (see src/service.js).
  poll_frequency: 60,
  // Instantaneous power (W) above which `power_threshold_exceeded` fires.
  // 0 disables the trigger.
  power_threshold: 0,
};

const number = (value, fallback) => {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    serial_port: String(raw.serial_port || DEFAULT_CONFIG.serial_port).trim(),
    // Credentials are secrets: never logged, never defaulted.
    route_b_id: String(raw.route_b_id ?? '').trim(),
    route_b_password: String(raw.route_b_password ?? '').trim(),
    poll_frequency: Math.max(60, number(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency)),
    power_threshold: Math.max(0, number(raw.power_threshold, DEFAULT_CONFIG.power_threshold)),
  };
}

/** True when the Route B credentials are filled in. */
export function hasCredentials(config) {
  return config.route_b_id.length > 0 && config.route_b_password.length > 0;
}
