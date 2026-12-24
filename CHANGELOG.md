# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-19

### Added

- First version of the Smart Meter B Route integration, created from the Gladys JavaScript template.
- Reading of a Japanese Route B smart meter through a Wi-SUN USB dongle (ECHONET Lite): instantaneous power, cumulative energy and R/T currents, as one device identified by the meter's serial number.
- Scene triggers `power_threshold_exceeded` and `meter_offline`, scene action `read_meter_now` and dashboard widget `meter_status`.
- Configuration: serial port, Route B ID and password (secrets), refresh interval and power threshold, with a "Test the connection" button.
- Manifest texts and documentation in English, French, German and Spanish; `transports: local` and `countries: JP`.

### Removed

- The template's demo devices, Open-Meteo weather example, and their tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-smart-meter-b-route/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-smart-meter-b-route/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-smart-meter-b-route/releases/tag/v1.1.0
