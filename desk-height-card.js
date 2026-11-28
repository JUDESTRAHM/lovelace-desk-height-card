/*!
 * Desk Height Card for Home Assistant
 * MIT License. Independent implementation; no code from other cards.
 * A motorized sit/stand desk: live height, an animated desk drawing, up/down/stop and height presets.
 */
const CARD_VERSION = "1.0.0";
// Reserved for a future optional supporter tier. Nothing is gated today.
const PRO_ENABLED = false;

const DEFAULTS = { unit: "auto", height_offset: 0 };
const TO_CM = { m: 100, cm: 1, mm: 0.1, in: 2.54, '"': 2.54, ft: 30.48 };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isNum = (v) => v !== null && v !== undefined && v !== "" && typeof v !== "boolean" && Number.isFinite(Number(v));
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const ON = (s) => !!s && s.state === "on";
const OFFLINE = (s) => !s || s.state === "unavailable" || s.state === "unknown";

const CSS = `
:host{display:block}
ha-card{overflow:hidden}
.wrap{padding:14px 16px 16px;color:var(--primary-text-color,#212121)}
.head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.name{font-size:.95em;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.badge{flex:none;font-size:.75em;padding:2px 8px;border-radius:10px;background:var(--secondary-background-color,#e0e0e0);opacity:.9}
.badge.warn{background:var(--warning-color,#ffa600);color:#000}
.badge.live{background:var(--primary-color,#03a9f4);color:#fff}
.body{display:flex;align-items:center;gap:12px;margin-top:6px}
.read{flex:1;min-width:0}
.height{font-size:2.4em;font-weight:500;line-height:1.05}
.height .unit{font-size:.4em;margin-left:3px;opacity:.7;font-weight:400}
.range{font-size:.8em;opacity:.6;margin-top:2px}
svg.desk{flex:none;width:120px;height:104px}
.desk .top{fill:var(--primary-color,#03a9f4)}
.desk .leg{fill:var(--secondary-text-color,#727272)}
.desk .leg2{fill:var(--primary-text-color,#424242);opacity:.55}
.desk .floor{stroke:var(--divider-color,#bdbdbd);stroke-width:2;stroke-linecap:round}
.desk .item{fill:var(--secondary-text-color,#727272);opacity:.8}
.desk .screen{fill:var(--card-background-color,#fff);stroke:var(--secondary-text-color,#727272);stroke-width:2}
.ctl{display:flex;gap:8px;margin-top:12px}
.presets{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
button{font:inherit;color:inherit;background:var(--secondary-background-color,#eee);border:1px solid var(--divider-color,#ccc);border-radius:10px;padding:8px 14px;cursor:pointer;min-height:40px}
.ctl button{flex:1}
button:hover:not(:disabled){border-color:var(--primary-color,#03a9f4)}
button:focus-visible{outline:2px solid var(--primary-color,#03a9f4);outline-offset:2px}
button:disabled{opacity:.4;cursor:default}
button.active{background:var(--primary-color,#03a9f4);color:#fff;border-color:transparent}
button .t{opacity:.75;font-size:.85em;margin-left:4px}
.empty{padding:16px;opacity:.7}
`;

export class DeskHeightCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._key = null;
  }
  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    if (!config.desk || typeof config.desk !== "string" || !config.desk.startsWith("cover.")) throw new Error("`desk` must be a cover entity (cover.*)");
    for (const k of ["height_sensor", "moving_sensor", "connection_sensor"]) {
      if (config[k] !== undefined && typeof config[k] !== "string") throw new Error(`\`${k}\` must be an entity id`);
    }
    if (config.presets !== undefined && !Array.isArray(config.presets)) throw new Error("`presets` must be a list");
    this._config = { ...DEFAULTS, ...config };
    this._key = null;
    this._render();
  }
  set hass(hass) {
    this._hass = hass;
    this._render();
  }
  get hass() { return this._hass; }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 6, rows: 4, min_columns: 4, min_rows: 3 }; }
  static getStubConfig(hass) {
    const e = hass && Object.keys(hass.states || {}).find((k) => k.startsWith("cover."));
    return { desk: e || "cover.desk", min_height: 62, max_height: 127, presets: [{ label: "Sit", target: 76 }, { label: "Stand", target: 108 }] };
  }
  static getConfigElement() { return document.createElement("desk-height-card-editor"); }

  _unit() {
    const u = this._config.unit;
    if (u === "cm" || u === "in") return u;
    const len = this._hass && this._hass.config && this._hass.config.unit_system && this._hass.config.unit_system.length;
    return len === "mi" || len === "ft" || len === "in" ? "in" : "cm";
  }
  _presets() {
    const c = this._config;
    return (c.presets || []).filter((p) => p && typeof p === "object" && (isNum(p.target) || isNum(p.position))).slice(0, 8);
  }
  // Current height in cm (absolute) or null.
  _heightCm() {
    const c = this._config, h = this._hass;
    const s = c.height_sensor && h.states[c.height_sensor];
    if (s && isNum(s.state)) {
      const u = String(s.attributes.unit_of_measurement || "").toLowerCase();
      const f = TO_CM[u] ?? 1;
      return Number(s.state) * f + (isNum(c.height_offset) ? Number(c.height_offset) : 0);
    }
    const cov = h.states[c.desk];
    if (cov && isNum(cov.attributes.current_position) && isNum(c.min_height) && isNum(c.max_height)) {
      return Number(c.min_height) + (Number(cov.attributes.current_position) / 100) * (Number(c.max_height) - Number(c.min_height));
    }
    return null;
  }
  _fraction(cm) {
    const c = this._config;
    if (cm !== null && isNum(c.min_height) && isNum(c.max_height) && Number(c.max_height) > Number(c.min_height)) {
      return clamp((cm - Number(c.min_height)) / (Number(c.max_height) - Number(c.min_height)), 0, 1);
    }
    const cov = this._hass.states[c.desk];
    if (cov && isNum(cov.attributes.current_position)) return clamp(Number(cov.attributes.current_position) / 100, 0, 1);
    return 0.5;
  }
  _fmtHeight(cm, unit) {
    const v = unit === "in" ? cm / 2.54 : cm;
    return Math.round(v * 10) / 10;
  }
  _svg(f, moving) {
    // Original line-art desk: floor, two telescoping legs, a desktop that rises with f, a monitor and a mug on top.
    const floor = 98, minTop = 66, maxTop = 22;
    const top = Math.round((minTop + (maxTop - minTop) * f) * 10) / 10;
    const outerTop = 62; // fixed lower leg segment top
    const innerTop = top + 6;
    const leg = (x) => `<rect class="leg" x="${x}" y="${outerTop}" width="9" height="${floor - 6 - outerTop}" rx="2"/><rect class="leg2" x="${x + 2}" y="${innerTop}" width="5" height="${Math.max(0, outerTop + 4 - innerTop)}" rx="1.5"/><rect class="leg" x="${x - 4}" y="${floor - 6}" width="17" height="6" rx="3"/>`;
    return `<svg class="desk" viewBox="0 0 120 104" role="img" aria-label="Desk drawing"${moving ? ' data-moving="1"' : ""}>
<line class="floor" x1="6" y1="${floor + 2}" x2="114" y2="${floor + 2}"/>
${leg(24)}${leg(87)}
<rect class="top" x="10" y="${top}" width="100" height="6" rx="3"/>
<rect class="screen" x="44" y="${top - 22}" width="32" height="19" rx="2.5"/><rect class="item" x="58" y="${top - 3}" width="4" height="3"/>
<rect class="item" x="88" y="${top - 9}" width="8" height="9" rx="2"/>
</svg>`;
  }
  _stateSnapshot() {
    const c = this._config, h = this._hass;
    const cov = h.states[c.desk];
    const move = c.moving_sensor ? h.states[c.moving_sensor] : null;
    const conn = c.connection_sensor ? h.states[c.connection_sensor] : null;
    return { cov, move, conn, cm: cov ? this._heightCm() : null };
  }
  _render() {
    const c = this._config, h = this._hass;
    if (!c || !this.shadowRoot) return;
    if (!h) { this.shadowRoot.innerHTML = ""; this._key = null; return; }
    const { cov, move, conn, cm } = this._stateSnapshot();
    const unit = this._unit();
    const key = JSON.stringify([c, unit, cov && [cov.state, cov.attributes.friendly_name, cov.attributes.current_position], move && move.state, conn && conn.state, cm]);
    if (key === this._key) return;
    this._key = key;
    if (!cov) { this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card><div class="empty">Entity not found: ${esc(c.desk)}</div></ha-card>`; return; }
    const offline = cov.state === "unavailable" || (conn && conn.state === "off");
    const moving = ON(move) || cov.state === "opening" || cov.state === "closing";
    const name = c.name === undefined ? (cov.attributes.friendly_name || "") : c.name;
    const f = this._fraction(cm);
    const badge = offline ? `<span class="badge warn">Disconnected</span>` : moving ? `<span class="badge live">${cov.state === "closing" ? "Lowering" : cov.state === "opening" ? "Raising" : "Moving"}</span>` : "";
    const range = isNum(c.min_height) && isNum(c.max_height) ? `${this._fmtHeight(Number(c.min_height), unit)} – ${this._fmtHeight(Number(c.max_height), unit)} ${unit}` : "";
    const presets = this._presets().map((p, i) => {
      const target = isNum(p.target) ? Number(p.target) : null;
      const active = target !== null && cm !== null && Math.abs(cm - target) <= 1;
      const label = p.label ?? (target !== null ? `${this._fmtHeight(target, unit)}` : `${p.position}%`);
      return `<button type="button" class="preset${active ? " active" : ""}" data-i="${i}"${offline ? " disabled" : ""}${active ? ' aria-pressed="true"' : ' aria-pressed="false"'}>${esc(label)}${target !== null ? `<span class="t">${esc(this._fmtHeight(target, unit))}</span>` : ""}</button>`;
    }).join("");
    this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card><div class="wrap">
<div class="head"><div class="name">${esc(name)}</div>${badge}</div>
<div class="body"><div class="read"><div class="height">${cm !== null ? esc(this._fmtHeight(cm, unit)) : "&ndash;"}<span class="unit">${esc(unit)}</span></div>${range ? `<div class="range">${esc(range)}</div>` : ""}</div>${this._svg(f, moving)}</div>
<div class="ctl"><button type="button" data-act="up"${offline ? " disabled" : ""} aria-label="Raise desk">&#9650; Up</button><button type="button" data-act="stop"${offline ? " disabled" : ""} aria-label="Stop desk">&#9632; Stop</button><button type="button" data-act="down"${offline ? " disabled" : ""} aria-label="Lower desk">&#9660; Down</button></div>
${presets ? `<div class="presets">${presets}</div>` : ""}
</div></ha-card>`;
    for (const b of this.shadowRoot.querySelectorAll("button[data-act]")) b.addEventListener("click", () => this._act(b.dataset.act));
    for (const b of this.shadowRoot.querySelectorAll("button.preset")) b.addEventListener("click", () => this._preset(Number(b.dataset.i)));
  }
  _act(act) {
    const h = this._hass, id = this._config.desk;
    if (!h) return;
    const svc = { up: "open_cover", down: "close_cover", stop: "stop_cover" }[act];
    if (svc) h.callService("cover", svc, { entity_id: id });
  }
  _preset(i) {
    const c = this._config, h = this._hass;
    const p = this._presets()[i];
    if (!p || !h) return;
    let pos;
    if (isNum(p.position)) pos = Number(p.position);
    else if (isNum(c.min_height) && isNum(c.max_height) && Number(c.max_height) > Number(c.min_height)) pos = ((Number(p.target) - Number(c.min_height)) / (Number(c.max_height) - Number(c.min_height))) * 100;
    else return; // a target needs min_height and max_height
    pos = Math.round(clamp(pos, 0, 100));
    h.callService("cover", "set_cover_position", { entity_id: c.desk, position: pos });
  }
}

const EDITOR_SCHEMA = [
  { name: "desk", required: true, selector: { entity: { domain: "cover" } } },
  { name: "name", selector: { text: {} } },
  { name: "height_sensor", selector: { entity: { domain: "sensor" } } },
  { name: "moving_sensor", selector: { entity: { domain: "binary_sensor" } } },
  { name: "connection_sensor", selector: { entity: { domain: "binary_sensor" } } },
  { type: "grid", name: "", schema: [
    { name: "min_height", selector: { number: { mode: "box", unit_of_measurement: "cm" } } },
    { name: "max_height", selector: { number: { mode: "box", unit_of_measurement: "cm" } } },
  ] },
  { name: "unit", selector: { select: { mode: "dropdown", options: [{ value: "auto", label: "Automatic" }, { value: "cm", label: "Centimeters" }, { value: "in", label: "Inches" }] } } },
  { name: "height_offset", selector: { number: { mode: "box", step: 0.1, unit_of_measurement: "cm" } } },
];

export class DeskHeightCardEditor extends HTMLElement {
  setConfig(config) { this._config = config; this._render(); }
  set hass(h) { this._hass = h; if (this._form) this._form.hass = h; }
  _render() {
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => (s.name || "").replace(/_/g, " ");
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const prev = this._config || {};
        const config = { ...prev, ...(ev.detail.value || {}) }; // presets (YAML) are kept
        for (const k of Object.keys(config)) if (config[k] === "" || config[k] === undefined || config[k] === null) delete config[k];
        if (config.unit === "auto") delete config.unit;
        this._config = config;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = EDITOR_SCHEMA;
    this._form.data = { ...DEFAULTS, ...this._config };
  }
}

if (typeof customElements !== "undefined") {
  if (!customElements.get("desk-height-card")) customElements.define("desk-height-card", DeskHeightCard);
  if (!customElements.get("desk-height-card-editor")) customElements.define("desk-height-card-editor", DeskHeightCardEditor);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "desk-height-card")) {
    window.customCards.push({ type: "desk-height-card", name: "Desk Height Card", description: "Sit/stand desk: live height, desk drawing, up/down/stop and height presets.", preview: false });
  }
  console.info(`%c DESK-HEIGHT-CARD %c v${CARD_VERSION} `, "color:white;background:#03a9f4;font-weight:700", "color:#03a9f4;background:white");
}
