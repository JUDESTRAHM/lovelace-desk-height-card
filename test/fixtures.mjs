export function mockHass(over = {}) {
  const calls = [];
  const hass = {
    calls,
    config: { unit_system: { length: "km" } },
    states: {
      "cover.desk": { state: "closed", attributes: { friendly_name: "Office desk", current_position: 28 } },
      "sensor.desk_height": { state: "0.84", attributes: { unit_of_measurement: "m" } },
      "sensor.desk_height_cm": { state: "92", attributes: { unit_of_measurement: "cm" } },
      "sensor.desk_height_in": { state: "30", attributes: { unit_of_measurement: "in" } },
      "binary_sensor.desk_moving": { state: "off", attributes: {} },
      "binary_sensor.desk_connection": { state: "on", attributes: {} },
      "cover.xss": { state: "open", attributes: { friendly_name: "<img src=x onerror=alert(1)>" } },
    },
    callService(...a) { calls.push(a); },
    ...over,
  };
  return hass;
}
