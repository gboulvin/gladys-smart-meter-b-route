# Smart Meter B Route

Reads a Japanese **Route B** smart electricity meter from Gladys: instantaneous power (W), cumulative energy (kWh) and the R/T phase currents (A). Everything stays on your local network: the meter is reached over Wi-SUN through a USB dongle.

## Installation

1. Ask your electricity company for **Route B** service. They send a 32-character **ID** and a 12-character **password**.
2. Plug a Wi-SUN USB dongle (ROHM BP35A1 / RL7023 type) into the machine running Gladys, within range of the meter.
3. Expose the dongle to the integration container (for example `/dev/ttyUSB0`) and make sure the `node` user can read and write it.
4. Install the integration from the Gladys store.

## Configuration

- **Serial port**: path of the dongle in the container (default `/dev/ttyUSB0`).
- **Route B ID** and **password**: stored as secrets.
- **Refresh interval**: 60 to 3600 seconds.
- **Power threshold**: power in W above which the scene trigger fires (0 disables it).

Use **Test the connection**: joining the meter's network can take about a minute.

## Usage

The meter appears in the Discovery screen once it has answered (serial-number based identifier, so it never changes). Add it to get power, energy and current history.

### Scenes and dashboards

- Trigger **Power threshold exceeded**: fires when the power crosses the threshold upward (variables: power, threshold).
- Trigger **Meter offline**: fires once when the meter stops answering after 3 reads (variable: failed reads).
- Scene action **Read the meter now**: returns the power and the energy.
- Widget **Smart meter**: live power and energy, connection state, last read and a "Read now" button.

## Help

Nothing is found: check the ID and password, and that the dongle is within range. The USB device must be readable by the container. Report problems on the GitHub repository of the integration.
