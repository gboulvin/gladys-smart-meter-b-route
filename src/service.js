// -----------------------------------------------------------------------------
// Meter service: reads the meter, publishes the states, fires the scene
// triggers and keeps the status the widget shows. All the logic that is not
// protocol and not SDK wiring lives here.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { hasCredentials } from './config.js';
import { t } from './i18n.js';
import { buildDevice, buildStates, deviceExternalId } from './devices/smartMeter.js';

const logger = createLogger({ name: 'service' });

// Scene trigger keys fired by the code (checked against the manifest).
export const TRIGGERS = {
  POWER_THRESHOLD_EXCEEDED: 'power_threshold_exceeded',
  METER_OFFLINE: 'meter_offline',
};
export const SCENE_TRIGGER_KEYS = Object.values(TRIGGERS);

// Consecutive failed reads before the meter counts as offline.
const OFFLINE_AFTER_FAILURES = 3;

const MISSING_CREDENTIALS = t(
  'Fill in the Route B ID and password first.',
  "Renseignez d'abord l'identifiant et le mot de passe Route B.",
  'Tragen Sie zuerst die Route-B-ID und das Passwort ein.',
  'Introduzca primero el ID y la contraseña de Route B.',
);

export function createService({ connection }) {
  const state = {
    serial: null,
    reading: null,
    readAt: null,
    failures: 0,
    lastError: null,
    overThreshold: false,
    offlineNotified: false,
    lastRunAt: 0,
  };

  async function fire(gladys, key, data) {
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (error) {
      logger.error(`Scene event ${key} failed`, error);
    }
  }

  async function onSuccess(gladys, config, reading) {
    const serialChanged = state.serial !== reading.serial;
    state.serial = reading.serial;
    state.reading = reading;
    state.readAt = new Date();
    state.failures = 0;
    state.lastError = null;
    state.offlineNotified = false;

    // Idempotent upsert by external_id: lets the user add the meter from the
    // Discovery screen as soon as it answered once.
    if (serialChanged) {
      await gladys.publishDiscoveredDevices([buildDevice(gladys, reading.serial)]);
    }
    const states = buildStates(gladys, reading);
    if (states.length > 0) {
      await gladys.publishChangedStates(states, { heartbeat: 30 * 60 * 1000 });
    }
    await gladys.setConnectionStatus(true).catch(() => {});

    // Fire on the crossing only, never once per read above the threshold.
    const threshold = config.power_threshold;
    if (threshold > 0 && reading.power !== null) {
      if (reading.power >= threshold && !state.overThreshold) {
        state.overThreshold = true;
        await fire(gladys, TRIGGERS.POWER_THRESHOLD_EXCEEDED, {
          device: deviceExternalId(gladys, reading.serial),
          power: reading.power,
          threshold,
        });
      } else if (reading.power < threshold) {
        state.overThreshold = false;
      }
    }
    gladys.requestWidgetRefresh('meter_status');
  }

  async function onFailure(gladys, error) {
    state.failures += 1;
    state.lastError = error.message;
    logger.warn(`Read failed (${state.failures} in a row): ${error.message}`);
    if (state.failures >= OFFLINE_AFTER_FAILURES) {
      await gladys
        .setConnectionStatus(
          false,
          t(
            'The meter does not answer, check the dongle and the Route B credentials.',
            'Le compteur ne répond pas, vérifiez la clé et les identifiants Route B.',
            'Der Zähler antwortet nicht, prüfen Sie den Dongle und die Route-B-Zugangsdaten.',
            'El contador no responde, compruebe el dongle y las credenciales de Route B.',
          ),
        )
        .catch(() => {});
      if (!state.offlineNotified) {
        state.offlineNotified = true;
        await fire(gladys, TRIGGERS.METER_OFFLINE, {
          device: state.serial ? deviceExternalId(gladys, state.serial) : null,
          failures: state.failures,
        });
      }
    }
    gladys.requestWidgetRefresh('meter_status');
  }

  /** Read the meter now. Rejects when it cannot be read. */
  async function refresh(gladys, config) {
    if (!hasCredentials(config)) {
      throw new Error(MISSING_CREDENTIALS.en);
    }
    try {
      const reading = await connection.read(config);
      await onSuccess(gladys, config, reading);
      return reading;
    } catch (error) {
      await onFailure(gladys, error);
      throw error;
    }
  }

  return {
    state,
    refresh,

    /** Called by onPoll (every minute): honors the interval the user chose. */
    async poll(gladys, config, now = Date.now()) {
      if (!hasCredentials(config) || now - state.lastRunAt < config.poll_frequency * 1000 - 1000) {
        return false;
      }
      state.lastRunAt = now;
      await refresh(gladys, config).catch(() => {});
      return true;
    },

    /** Scan request: read the meter once so its serial number is known. */
    async discover(gladys, config) {
      if (state.serial) {
        await gladys.publishDiscoveredDevices([buildDevice(gladys, state.serial)]);
        return;
      }
      await refresh(gladys, config).catch(() => {});
    },

    close() {
      connection.close();
    },
  };
}
