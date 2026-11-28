import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { mockHass } from "./fixtures.mjs";

const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true, url: "http://localhost/" });
for (const k of ["window", "document", "HTMLElement", "customElements", "CustomEvent", "Event"]) {
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
}
await import("../desk-height-card.js");
const tick = () => new Promise((r) => setTimeout(r, 0));
const base = { desk: "cover.desk", height_sensor: "sensor.desk_height", min_height: 62, max_height: 127, presets: [{ label: "Sit", target: 76 }, { label: "Stand", target: 108 }] };
const make = async (config = base, hass = mockHass()) => {
  const el = document.createElement("desk-height-card");
  document.body.appendChild(el);
  el.setConfig(config);
  el.hass = hass;
  await tick();
  return el;
};
const q = (el, sel) => el.shadowRoot.querySelector(sel);
const text = (el, sel) => q(el, sel)?.textContent.replace(/ /g, " ").trim();

test("registers element, editor and customCards entry", () => {
  assert.ok(customElements.get("desk-height-card"));
  assert.ok(customElements.get("desk-height-card-editor"));
  assert.ok(window.customCards.some((c) => c.type === "desk-height-card"));
});
test("rejects bad config", () => {
  const el = document.createElement("desk-height-card");
  assert.throws(() => el.setConfig(null));
  assert.throws(() => el.setConfig({}));
  assert.throws(() => el.setConfig({ desk: "sensor.x" }));
  assert.throws(() => el.setConfig({ desk: "cover.d", presets: "no" }));
  assert.throws(() => el.setConfig({ desk: "cover.d", height_sensor: 5 }));
});
test("reads a meter sensor and shows centimeters", async () => {
  const el = await make();
  assert.equal(text(el, ".name"), "Office desk");
  assert.match(text(el, ".height"), /^84\s*cm$/);
  assert.match(text(el, ".range"), /62 – 127 cm/);
});
test("handles cm and inch sensors", async () => {
  let el = await make({ ...base, height_sensor: "sensor.desk_height_cm" });
  assert.match(text(el, ".height"), /^92\s*cm$/);
  el = await make({ ...base, height_sensor: "sensor.desk_height_in" });
  assert.match(text(el, ".height"), /^76\.2\s*cm$/);
});
test("unit in shows inches, automatic follows the unit system", async () => {
  let el = await make({ ...base, unit: "in" });
  assert.match(text(el, ".height"), /^33\.1\s*in$/);
  el = await make(base, mockHass({ config: { unit_system: { length: "mi" } } }));
  assert.match(text(el, ".height"), /in$/);
});
test("height_offset is added to the reading", async () => {
  const el = await make({ ...base, height_offset: -2 });
  assert.match(text(el, ".height"), /^82\s*cm$/);
});
test("falls back to cover position when there is no height sensor", async () => {
  const el = await make({ desk: "cover.desk", min_height: 60, max_height: 120 });
  assert.match(text(el, ".height"), /^76\.8\s*cm$/);
});
test("shows a dash when nothing can be read", async () => {
  const el = await make({ desk: "cover.xss" });
  assert.match(text(el, ".height"), /^–\s*cm$/);
});
test("up, stop and down call the cover services", async () => {
  const h = mockHass();
  const el = await make(base, h);
  q(el, '[data-act="up"]').click();
  q(el, '[data-act="stop"]').click();
  q(el, '[data-act="down"]').click();
  assert.deepEqual(h.calls, [
    ["cover", "open_cover", { entity_id: "cover.desk" }],
    ["cover", "stop_cover", { entity_id: "cover.desk" }],
    ["cover", "close_cover", { entity_id: "cover.desk" }],
  ]);
});
test("preset target becomes a cover position between min and max", async () => {
  const h = mockHass();
  const el = await make(base, h);
  q(el, '.preset[data-i="1"]').click();
  assert.deepEqual(h.calls[0], ["cover", "set_cover_position", { entity_id: "cover.desk", position: 71 }]);
  q(el, '.preset[data-i="0"]').click();
  assert.deepEqual(h.calls[1], ["cover", "set_cover_position", { entity_id: "cover.desk", position: 22 }]);
});
test("preset with position works without min/max; target without them does nothing", async () => {
  const h = mockHass();
  let el = await make({ desk: "cover.desk", presets: [{ label: "Half", position: 50 }] }, h);
  q(el, ".preset").click();
  assert.deepEqual(h.calls[0], ["cover", "set_cover_position", { entity_id: "cover.desk", position: 50 }]);
  el = await make({ desk: "cover.desk", presets: [{ label: "X", target: 90 }] }, h);
  q(el, ".preset").click();
  assert.equal(h.calls.length, 1);
});
test("preset within 1 cm of the height is active", async () => {
  const h = mockHass();
  h.states["sensor.desk_height"].state = "1.075";
  const el = await make(base, h);
  assert.ok(q(el, '.preset[data-i="1"]').classList.contains("active"));
  assert.ok(!q(el, '.preset[data-i="0"]').classList.contains("active"));
});
test("moving and disconnected states", async () => {
  const h = mockHass();
  h.states["binary_sensor.desk_moving"].state = "on";
  let el = await make({ ...base, moving_sensor: "binary_sensor.desk_moving" }, h);
  assert.match(text(el, ".badge"), /Moving/);
  h.states["binary_sensor.desk_connection"].state = "off";
  el = await make({ ...base, connection_sensor: "binary_sensor.desk_connection" }, h);
  assert.match(text(el, ".badge"), /Disconnected/);
  assert.ok(q(el, '[data-act="up"]').disabled);
});
test("closing cover shows Lowering", async () => {
  const h = mockHass();
  h.states["cover.desk"].state = "closing";
  const el = await make(base, h);
  assert.match(text(el, ".badge"), /Lowering/);
});
test("unknown entity shows a message", async () => {
  const el = await make({ desk: "cover.nope" });
  assert.match(text(el, ".empty"), /Entity not found: cover\.nope/);
});
test("escapes names and labels", async () => {
  const el = await make({ desk: "cover.xss", presets: [{ label: "<b>x</b>", position: 10 }] });
  assert.equal(el.shadowRoot.querySelector("img"), null);
  assert.equal(q(el, ".name").textContent, "<img src=x onerror=alert(1)>");
  assert.equal(q(el, ".preset b"), null);
});
test("does not re-render (or steal focus) on unrelated hass updates", async () => {
  const h = mockHass();
  const el = await make(base, h);
  const btn = q(el, '[data-act="up"]');
  el.hass = { ...h, states: { ...h.states, "sensor.other": { state: "1", attributes: {} } } };
  assert.equal(q(el, '[data-act="up"]'), btn);
  const h2 = { ...h, states: { ...h.states, "sensor.desk_height": { state: "0.9", attributes: { unit_of_measurement: "m" } } } };
  el.hass = h2;
  assert.notEqual(q(el, '[data-act="up"]'), btn);
  assert.match(text(el, ".height"), /^90\s*cm$/);
});
test("desktop rises with the height", async () => {
  const h = mockHass();
  h.states["sensor.desk_height"].state = "0.62";
  const lo = Number((await make(base, h)).shadowRoot.querySelector("rect.top").getAttribute("y"));
  h.states["sensor.desk_height"].state = "1.27";
  const hi = Number((await make(base, h)).shadowRoot.querySelector("rect.top").getAttribute("y"));
  assert.ok(hi < lo);
});
test("editor emits config-changed and keeps presets", async () => {
  const ed = document.createElement("desk-height-card-editor");
  document.body.appendChild(ed);
  ed.setConfig(base);
  const form = ed.querySelector("ha-form");
  assert.ok(form);
  assert.equal(form.schema[0].name, "desk");
  let got;
  ed.addEventListener("config-changed", (e) => (got = e.detail.config));
  form.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...base, name: "Desk", unit: "auto" } } }));
  assert.equal(got.name, "Desk");
  assert.equal(got.unit, undefined);
  assert.deepEqual(got.presets, base.presets);
});
