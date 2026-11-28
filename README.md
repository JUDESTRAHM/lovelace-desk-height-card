# Desk Height Card

A card for motorized sit/stand desks in Home Assistant: live height, a small desk drawing that rises and lowers with it, Up / Stop / Down buttons and height presets. No dependencies, one JavaScript file, a visual editor included.

It works with the entities Home Assistant already creates for a desk: a `cover` (open, close, stop, set position), a height `sensor` and, optionally, a "moving" and a "connection" binary sensor. That covers the core `idasen_desk` integration as well as ESPHome desk controllers. The height sensor can report meters, centimeters, millimeters, inches or feet; the card converts it for you, so no helper sensor is needed.

![Desk Height Card](https://raw.githubusercontent.com/JUDESTRAHM/lovelace-desk-height-card/main/screenshot.png)

_The screenshot is rendered from a mocked `hass` object in a test page (see `test/`). This card has not been tested against a real desk or a real Home Assistant install yet; please report anything that differs._

## Install

HACS: open HACS, search for "Desk Height Card" under Frontend, download, reload the browser.

Manual: copy `desk-height-card.js` to `config/www/`, then add a dashboard resource `/local/desk-height-card.js` of type `JavaScript module`.

## Use

Add the card from the card picker ("Desk Height Card") or in YAML:

```yaml
type: custom:desk-height-card
desk: cover.desk
height_sensor: sensor.desk_height
moving_sensor: binary_sensor.desk_moving
connection_sensor: binary_sensor.desk_connection
min_height: 62
max_height: 127
presets:
  - label: Sit
    target: 76
  - label: Stand
    target: 108
```

| Key | Description |
| --- | --- |
| `desk` | Required. The desk's `cover.*` entity. Up, Stop and Down call `cover.open_cover`, `cover.stop_cover` and `cover.close_cover`. |
| `name` | Title. Defaults to the entity name; use `" "` to hide it. |
| `height_sensor` | Sensor with the current height. Its unit (`m`, `cm`, `mm`, `in`, `ft`) is read from the sensor. Without it, the height is estimated from the cover position and `min_height` / `max_height`. |
| `moving_sensor` | Optional binary sensor; on shows a "Moving" badge. The cover states `opening` / `closing` show "Raising" / "Lowering". |
| `connection_sensor` | Optional binary sensor; off (or an unavailable cover) shows "Disconnected" and disables the buttons. |
| `min_height`, `max_height` | Lowest and highest height of your desk in centimeters (the height at cover position 0 % and 100 %). Needed for presets with `target`, the range line and the drawing. |
| `presets` | Up to 8 buttons. Each has `label` plus either `target` (a height in cm, converted to a cover position between `min_height` and `max_height`) or `position` (0-100, sent as is). The preset whose height is within 1 cm of the current one is highlighted. |
| `unit` | `auto` (default, follows your unit system), `cm` or `in`. Only changes what is shown; config values stay in cm. |
| `height_offset` | Centimeters added to the sensor reading, for example when you set a custom desktop offset in the integration. Default `0`. |

Presets are edited in YAML; the visual editor covers the other options and keeps your presets.

Presets move the desk with `cover.set_cover_position`, so they are only as exact as your desk's integration is. If the integration maps position 0-100 differently from your `min_height` / `max_height`, use `position` for the presets instead.

## Example dashboard

A small sample view you can paste into the raw configuration editor (replace the placeholder entity ids with your own):

```yaml
title: Office
path: office
type: sections
max_columns: 1
sections:
  - type: grid
    cards:
      - type: custom:desk-height-card
        desk: cover.desk
        height_sensor: sensor.desk_height
        min_height: 62
        max_height: 127
        presets:
          - label: Sit
            target: 76
          - label: Stand
            target: 108
      - type: grid
        columns: 2
        square: false
        cards:
          - type: tile
            entity: light.office
          - type: tile
            entity: climate.thermostat
          - type: tile
            entity: cover.garage_door
          - type: tile
            entity: lock.front_door
```

8 more ready-made views (living room, bedroom, kitchen, cameras, security, energy, mobile) are in the Home Dashboard Layout Pack ($9): https://dashpack.judestrahm.workers.dev/

Free dashboard guides with copy-paste YAML: https://dashpack.judestrahm.workers.dev/guides/

## Coming from `custom:linak-desk-card`

That card (`IhorSyerkov/linak-desk-card`) has not had a release since 2023. It was written for an ESPHome desk controller project that has since been archived, and it was never updated for Home Assistant's own desk integration (its issue #26 asks for this; #31 reports a wrong height). This card is an independent rewrite that reuses the same option names, so most configs work after changing the card type:

1. Change `type: custom:linak-desk-card` to `type: custom:desk-height-card`.
2. Remove the old resource (or uninstall it in HACS) and install this one.
3. Renamed or changed options:

| Old option | Here |
| --- | --- |
| `desk` | `desk` (same) |
| `height_sensor`, `moving_sensor`, `connection_sensor` | same names, all optional now; the height unit is read from the sensor |
| `min_height`, `max_height` | same names, in cm |
| `presets` with `label` and `target` | same, plus `position` as an alternative |
| `name` | `name` (same) |
| _(none)_ | new: `unit`, `height_offset` |

4. Check the layout: this card is a similar but not pixel-identical design, and the drawing is new.

This project is not affiliated with the author of that card or with any desk maker.

## More cards by the same author

- [activity-feed-card](https://github.com/JUDESTRAHM/activity-feed-card): Activity feed card for Home Assistant: entity changes, calendar events and notifications in one timeline (maintained replacement for home-feed-card) (in HACS default)
- [lovelace-room-banner-card](https://github.com/JUDESTRAHM/lovelace-room-banner-card): Home Assistant Lovelace card: a linkable room banner with a heading and live entity glances. Dependency-free, with a visual editor (in HACS default)
- [lovelace-glance-weather-card](https://github.com/JUDESTRAHM/lovelace-glance-weather-card): A compact Home Assistant weather card: condition, temperature, high/low and a few details, with a visual editor (in HACS default)
- [lovelace-round-sensor-card](https://github.com/JUDESTRAHM/lovelace-round-sensor-card): Circular gauge card for Home Assistant: one sensor as a ring with color stops. Maintained replacement for circle-sensor-card (in HACS default)
- [lovelace-camera-wall-card](https://github.com/JUDESTRAHM/lovelace-camera-wall-card): Lovelace camera card: one big camera plus thumbnails, jumps to the camera with motion. Visual editor, no dependencies (in HACS default)
- [lovelace-board-monitor-card](https://github.com/JUDESTRAHM/lovelace-board-monitor-card): Status card for single-board computers reporting over MQTT: temperature, CPU, memory, disk, OS, updates (in HACS default)
- [lovelace-entity-panel-card](https://github.com/JUDESTRAHM/lovelace-entity-panel-card): Shows the controls of an entity's more-info dialog inline as a Home Assistant card (in HACS default)
- [lovelace-zha-device-table-card](https://github.com/JUDESTRAHM/lovelace-zha-device-table-card): Sortable table of ZHA (Zigbee) devices with LQI, RSSI, availability and last seen for Home Assistant dashboards (in HACS default)
- [lovelace-energy-wheel-card](https://github.com/JUDESTRAHM/lovelace-energy-wheel-card): Home Assistant card: solar, grid, home and battery as a wheel of animated arrows, with power, energy and money views (HACS custom repository; default listing pending)
- [lovelace-light-controls-row](https://github.com/JUDESTRAHM/lovelace-light-controls-row): Home Assistant entities-card row for lights: toggle, brightness, color temperature, color sliders, picker and buttons (HACS custom repository; default listing pending)
- [lovelace-media-shelf-card](https://github.com/JUDESTRAHM/lovelace-media-shelf-card): Home Assistant card: browse playlists or albums of a media player as a cover grid, pick the speaker, tap to play (HACS custom repository; default listing pending)
- [lovelace-light-popup-sheet-card](https://github.com/JUDESTRAHM/lovelace-light-popup-sheet-card): Home Assistant light tile that opens a full-screen sheet with a big brightness slider and action buttons. Replaces the unmaintained light-popup-card (HACS custom repository; default listing pending)
- [Card Gate](https://github.com/JUDESTRAHM/lovelace-card-gate): put any card behind a password or confirm tap.
- [Radio Picker Card](https://github.com/JUDESTRAHM/lovelace-radio-picker-card): radio station picker.

## Development

```
npm install
npm test        # jsdom tests against a mocked hass
npm run screenshot
```

MIT licensed.
