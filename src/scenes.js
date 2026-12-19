// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), keyed by the same `key`; index.js
// registers each with `gladys.onSceneAction`. Scene TRIGGERS are fired by
// src/service.js. Never fire a trigger as a consequence of an action received
// here: a scene bound to it would loop.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Reads the meter now and returns the values to the following actions.
  async read_meter_now(gladys, { service, config }) {
    logger.info('Scene action read_meter_now');
    const reading = await service.refresh(gladys, config);
    return { power: reading.power, energy: reading.energy };
  },
};
