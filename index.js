// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration: SDK wiring only. The reading
// logic lives in src/service.js, the protocol in src/connection.js.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createConnection } from './src/connection.js';
import { normalizeConfig } from './src/config.js';
import { t } from './src/i18n.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { createService } from './src/service.js';
import { WIDGETS } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = createService({ connection: createConnection() });

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

// Gladys asks for the devices: read the meter once to learn its serial number.
gladys.onScanRequest(async () => {
  logger.info('onScanRequest');
  await service.discover(gladys, config);
});

// Gladys polls once a minute; the service honors the user's interval.
gladys.onPoll(async () => {
  await service.poll(gladys, config);
});

// The meter is read-only: nothing to command.
gladys.onSetValue(async (device, feature) => {
  throw new Error(`${feature.external_id} is read-only`);
});

// Configuration screen button: the ack is awaited under `timeout_seconds`.
gladys.onAction('test_connection', async () => {
  const reading = await service.refresh(gladys, config);
  return t(
    `Meter ${reading.serial} answered: ${reading.power ?? '?'} W, ${reading.energy ?? '?'} kWh.`,
    `Compteur ${reading.serial} joint : ${reading.power ?? '?'} W, ${reading.energy ?? '?'} kWh.`,
    `Zähler ${reading.serial} antwortet: ${reading.power ?? '?'} W, ${reading.energy ?? '?'} kWh.`,
    `Contador ${reading.serial} responde: ${reading.power ?? '?'} W, ${reading.energy ?? '?'} kWh.`,
  );
});

for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, service, config }));
}

for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, service, config }));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, service, config }),
  );
}

gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated');
  config = normalizeConfig(newConfig);
  service.state.lastRunAt = 0;
  service.state.overThreshold = false;
  gladys.requestWidgetRefresh('meter_status');
});

gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    // Initial read: publishes the device if the meter answers.
    await service.poll(gladys, config);
    if (!service.state.reading) {
      await gladys.setConnectionStatus(
        false,
        t(
          'Waiting for the first read of the meter.',
          'En attente de la première lecture du compteur.',
          'Warten auf die erste Messung des Zählers.',
          'Esperando la primera lectura del contador.',
        ),
      );
    }
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  service.close();
});

logger.info('Starting the Smart Meter B Route integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
