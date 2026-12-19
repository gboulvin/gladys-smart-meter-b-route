// -----------------------------------------------------------------------------
// ECHONET Lite frames for the "low-voltage smart electric energy meter" class
// (0x0288), the protocol spoken by Japanese Route B meters. Pure functions: no
// I/O, so they are tested with hand-built frames.
// -----------------------------------------------------------------------------

export const EPC = {
  SERIAL_NUMBER: 0x8d,
  COEFFICIENT: 0xd3,
  CUMULATIVE_DIGITS: 0xd7,
  CUMULATIVE_ENERGY: 0xe0,
  ENERGY_UNIT: 0xe1,
  INSTANTANEOUS_POWER: 0xe7,
  INSTANTANEOUS_CURRENT: 0xe8,
};

const ESV_GET = 0x62;
const ESV_GET_RES = 0x72;
const ESV_GET_SNA = 0x52;

// Controller object (us) and the meter object (class 0x0288, instance 1).
const SEOJ = [0x05, 0xff, 0x01];
const DEOJ = [0x02, 0x88, 0x01];

// Multiplier of the cumulative energy, by the value of EPC 0xE1.
const ENERGY_UNITS = {
  0x00: 1,
  0x01: 0.1,
  0x02: 0.01,
  0x03: 0.001,
  0x04: 0.0001,
  0x0a: 10,
  0x0b: 100,
  0x0c: 1000,
  0x0d: 10000,
};

// Sentinel the meter sends when a value is unavailable.
const INVALID_POWER = 0x7fffffff;
const INVALID_CURRENT = 0x7ffe;

/**
 * Build a Get request for the given properties.
 * @param {number} tid transaction id (16 bits)
 * @param {number[]} epcs properties to read
 * @returns {Buffer}
 */
export function buildGetFrame(tid, epcs) {
  const header = [
    0x10,
    0x81,
    (tid >> 8) & 0xff,
    tid & 0xff,
    ...SEOJ,
    ...DEOJ,
    ESV_GET,
    epcs.length,
  ];
  return Buffer.from([...header, ...epcs.flatMap((epc) => [epc, 0x00])]);
}

/**
 * Parse an ECHONET Lite response.
 * @param {Buffer} frame
 * @returns {{ tid: number, ok: boolean, properties: Map<number, Buffer> } | null}
 *   null when the frame is not a response from a smart meter
 */
export function parseFrame(frame) {
  if (frame.length < 12 || frame[0] !== 0x10 || frame[1] !== 0x81) {
    return null;
  }
  // The source object must be the meter (class 0x0288).
  if (frame[4] !== 0x02 || frame[5] !== 0x88) {
    return null;
  }
  const esv = frame[10];
  if (esv !== ESV_GET_RES && esv !== ESV_GET_SNA) {
    return null;
  }
  const properties = new Map();
  let offset = 12;
  for (let i = 0; i < frame[11]; i += 1) {
    if (offset + 2 > frame.length) {
      return null;
    }
    const epc = frame[offset];
    const size = frame[offset + 1];
    if (offset + 2 + size > frame.length) {
      return null;
    }
    properties.set(epc, frame.subarray(offset + 2, offset + 2 + size));
    offset += 2 + size;
  }
  return { tid: (frame[2] << 8) | frame[3], ok: esv === ESV_GET_RES, properties };
}

/** Instantaneous power in W, or null when unavailable. */
export function decodePower(data) {
  if (data?.length !== 4) {
    return null;
  }
  const value = data.readInt32BE(0);
  return value === INVALID_POWER ? null : value;
}

/** Instantaneous currents { r, t } in A (t is null on a single-phase line). */
export function decodeCurrents(data) {
  if (data?.length !== 4) {
    return null;
  }
  const read = (offset) => {
    const raw = data.readInt16BE(offset);
    return raw === INVALID_CURRENT ? null : raw / 10;
  };
  return { r: read(0), t: read(2) };
}

/** Multiplier of EPC 0xE1, or null for an unknown code. */
export function decodeEnergyUnit(data) {
  return data?.length === 1 ? (ENERGY_UNITS[data[0]] ?? null) : null;
}

/** Coefficient of EPC 0xD3: 1 when the meter does not provide one. */
export function decodeCoefficient(data) {
  return data?.length === 4 ? data.readUInt32BE(0) : 1;
}

/** Cumulative energy in kWh from EPC 0xE0, given the unit and coefficient. */
export function decodeEnergy(data, unit, coefficient) {
  if (data?.length !== 4 || unit === null) {
    return null;
  }
  const raw = data.readUInt32BE(0);
  // 8 digits max: anything above is the "no data" marker.
  if (raw > 99999999) {
    return null;
  }
  // Round to the unit's precision: 0.1 * 3 would otherwise read 0.30000000000000004.
  return Number((raw * coefficient * unit).toFixed(4));
}

/** Serial number (EPC 0x8D, ASCII, up to 12 bytes): padding bytes are dropped. */
export function decodeSerial(data) {
  if (!data || data.length === 0) {
    return null;
  }
  const text = data
    .toString('latin1')
    .replace(/[^\x20-\x7e]/g, '')
    .trim();
  return text.length > 0 ? text : null;
}
