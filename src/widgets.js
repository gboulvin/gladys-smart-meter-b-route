// -----------------------------------------------------------------------------
// Dashboard widget: the meter at a glance. The content comes from the service
// cache, never from the dongle (the core awaits it for 15 s at most); the live
// tiles follow the published states by themselves.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { hasCredentials } from './config.js';
import { FEATURE, featureExternalId } from './devices/smartMeter.js';
import { t } from './i18n.js';

const logger = createLogger({ name: 'widgets' });

export const METER_STATUS_WIDGET = 'meter_status';
export const READ_NOW_ACTION = 'read_now';

function connectionStatus(service, config) {
  const { failures, reading } = service.state;
  if (!hasCredentials(config)) {
    return {
      value: t('Not configured', 'Non configuré', 'Nicht konfiguriert', 'Sin configurar'),
      color: WIDGET_COLORS.WARNING,
    };
  }
  if (failures > 0) {
    return {
      value: t('Not answering', 'Ne répond pas', 'Antwortet nicht', 'Sin respuesta'),
      color: failures >= 3 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.WARNING,
    };
  }
  if (reading) {
    return {
      value: t('Connected', 'Connecté', 'Verbunden', 'Conectado'),
      color: WIDGET_COLORS.SUCCESS,
    };
  }
  return {
    value: t(
      'Waiting for a first read',
      'En attente de la première lecture',
      'Warten auf die erste Messung',
      'Esperando la primera lectura',
    ),
    color: WIDGET_COLORS.NEUTRAL,
  };
}

export const WIDGETS = {
  [METER_STATUS_WIDGET]: {
    async get(gladys, { service, config }) {
      logger.debug(`onWidgetGet <- ${METER_STATUS_WIDGET}`);
      const { serial, readAt } = service.state;
      const components = [];
      // Live tiles need the serial number: it is part of the feature ids.
      if (serial) {
        components.push(
          {
            type: 'value',
            label: t('Power', 'Puissance', 'Leistung', 'Potencia'),
            icon: 'zap',
            device_feature: featureExternalId(gladys, serial, FEATURE.POWER),
          },
          {
            type: 'value',
            label: t('Energy', 'Énergie', 'Energie', 'Energía'),
            icon: 'battery-charging',
            device_feature: featureExternalId(gladys, serial, FEATURE.ENERGY),
          },
        );
      }
      components.push({
        type: 'status',
        items: [
          {
            label: t(
              'Meter connection',
              'Connexion au compteur',
              'Verbindung zum Zähler',
              'Conexión con el contador',
            ),
            icon: 'wifi',
            ...connectionStatus(service, config),
          },
          {
            label: t('Last read', 'Dernière lecture', 'Letzte Messung', 'Última lectura'),
            icon: 'clock',
            value: readAt ? readAt.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '-',
            color: WIDGET_COLORS.NEUTRAL,
          },
        ],
      });
      components.push({
        type: 'button',
        label: t('Read now', 'Lire maintenant', 'Jetzt lesen', 'Leer ahora'),
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: READ_NOW_ACTION },
      });
      return { ttl_seconds: 300, components };
    },

    async action(gladys, { actionKey, service, config }) {
      logger.info(`onWidgetAction <- ${METER_STATUS_WIDGET}.${actionKey}`);
      if (actionKey !== READ_NOW_ACTION) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const reading = await service.refresh(gladys, config);
      return t(
        `Read: ${reading.power ?? '?'} W`,
        `Lu : ${reading.power ?? '?'} W`,
        `Gelesen: ${reading.power ?? '?'} W`,
        `Leído: ${reading.power ?? '?'} W`,
      );
    },
  },
};
