/** The most a drawing can be. `markup` and `picture` count letters. */
export const DRAWING_LIMITS = {
  film: 60,
  markup: 10_000_000,
  picture: 100_000,
  pictures: 2000,
  places: 400,
} as const;

/**
 * Runs inside QuickJS, which reaches no file, network or page. A drawing's program calls
 * `tool({...})`; `record` then plays every move there is and writes down each picture as markup,
 * which a browser lays out with the app's own styles. The program can change all of this, so it only
 * helps: `recordDrawing` checks what comes out, limits included.
 */
export const DRAWING_KIT = String.raw`"use strict";
var LIMITS = ${JSON.stringify(DRAWING_LIMITS)};
var made = null;
var problems = [];
var icons = new Set();

function note(what) {
  if (problems.length < 40 && !problems.includes(what)) problems.push(what);
}

var tool = (definition) => { made = definition; };

class Markup { constructor(text) { this.text = text; } }

var NAMED = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
var escaped = (value) => String(value).replace(/[&<>"]/g, (letter) => NAMED[letter]);

var KEPT_NAMES = new Set(["viewBox", "preserveAspectRatio", "clipPathUnits", "pathLength", "textLength", "lengthAdjust"]);
var VOID_TAGS = new Set(["br", "hr", "img"]);
var UNITLESS = new Set(["opacity", "zIndex", "flex", "flexGrow", "flexShrink", "fontWeight", "lineHeight", "order", "gridRow", "gridColumn", "gridRowStart", "gridColumnStart", "scale", "strokeWidth", "strokeDashoffset", "strokeOpacity", "fillOpacity", "aspectRatio"]);
var dashed = (name) => name.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
var isNothing = (value) => value === undefined || value === null || value === false;

function styleText(style) {
  return Object.entries(style)
    .filter(([, value]) => !isNothing(value))
    .map(([name, value]) => {
      const isLength = typeof value === "number" && value !== 0 && !UNITLESS.has(name) && !name.startsWith("--");
      return (name.startsWith("--") ? name : dashed(name)) + ":" + (isLength ? value + "px" : value);
    })
    .join(";");
}

function inside(value) {
  if (isNothing(value) || value === true) return "";
  if (Array.isArray(value)) return value.map(inside).join("");
  return value instanceof Markup ? value.text : escaped(value);
}

var Fragment = ({ children }) => new Markup(inside(children));

function attribute(tag, name, value) {
  if (["children", "key", "ref"].includes(name) || isNothing(value) || typeof value === "function") return "";
  if (typeof value === "number" && !Number.isFinite(value)) note("<" + tag + "> has " + name + " = " + value);
  const text = name === "style" ? styleText(value) : typeof value === "number" ? Math.round(value * 100) / 100 : value === true ? "" : value;
  const as = name === "className" ? "class" : KEPT_NAMES.has(name) || name.includes("-") ? name : dashed(name);
  return " " + as + '="' + escaped(text) + '"';
}

var h = (type, props, ...children) => {
  const all = Object.assign({}, props || {});
  if (children.length) all.children = children.length === 1 ? children[0] : children;
  if (typeof type === "function") return new Markup(inside(type(all)));
  const open = "<" + type + Object.entries(all).map(([name, value]) => attribute(type, name, value)).join("") + ">";
  return new Markup(VOID_TAGS.has(type) ? open : open + inside(all.children) + "</" + type + ">");
};

// The names JSX turns into, so a program can call anything of its own "h".
var __h = h;
var __Fragment = Fragment;
var cn = (...all) => all.flat(Infinity).filter(Boolean).join(" ");

var TONES = {
  accent: { border: "border-viz-accent", soft: "bg-viz-accent-soft", solid: "bg-viz-accent", stroke: "stroke-viz-accent", text: "text-viz-accent-text", write: "fill-viz-accent-text" },
  highlight: { border: "border-viz-highlight", soft: "bg-viz-highlight-soft", solid: "bg-viz-highlight", stroke: "stroke-viz-highlight", text: "text-viz-highlight-text", write: "fill-viz-highlight-text" },
  plain: { border: "border-foreground", soft: "bg-muted", solid: "bg-foreground", stroke: "stroke-foreground", text: "text-foreground", write: "fill-foreground" },
  secondary: { border: "border-viz-secondary", soft: "bg-viz-secondary-soft", solid: "bg-viz-secondary", stroke: "stroke-viz-secondary", text: "text-viz-secondary-text", write: "fill-viz-secondary-text" },
};
var toneOf = (tone) => TONES[tone] || TONES.accent;

/** A real thing, as the app's own drawn picture, in HTML. */
var Icon = ({ className, faded, gray, id, name, size = 40, style, turn }) => {
  icons.add(name);
  return h("img", { alt: "", className: cn("shrink-0 select-none", gray && "grayscale", faded && "opacity-35", className), "data-icon": name, height: size, id, style: Object.assign({ height: size, width: size }, turn ? { transform: "rotate(" + turn + "deg)" } : {}, style || {}), width: size });
};
/** The same picture inside an <svg>, by its middle. */
var Picture = ({ className, faded, gray, id, name, size = 40, turn, x, y }) => {
  icons.add(name);
  return h("image", { className: cn(gray && "grayscale", faded && "opacity-35", className), "data-icon": name, height: size, id, transform: turn ? "rotate(" + turn + " " + x + " " + y + ")" : undefined, width: size, x: x - size / 2, y: y - size / 2 });
};
/** What came out, stamped, in HTML. */
var Stamp = ({ children, id, tone }) => h("span", { className: cn("inline-block -rotate-2 rounded-lg border-[3px] px-4 py-1.5 text-center text-base leading-tight font-bold", toneOf(tone).text, toneOf(tone).border), "data-stamp": "", id }, children);
/** The same inside an <svg>, by its middle. */
var StampAt = ({ children, id, tone, x, y }) => {
  const width = Math.max(56, inside(children).replace(/<[^>]*>/g, "").length * 9 + 30);
  return h("g", { "data-stamp": "", id, transform: "translate(" + x + " " + y + ") rotate(-2)" },
    h("rect", { className: cn("fill-background", toneOf(tone).stroke), height: 34, rx: 8, strokeWidth: 3, width, x: -width / 2, y: -17 }),
    h("text", { className: cn(toneOf(tone).write, "text-base font-bold"), textAnchor: "middle", x: 0, y: 5.5 }, children));
};
/** A part of the world in a box of the drawing. at() is where a place is on it. */
var map = ({ east, height, north, south, west, width, x = 0, y = 0 }) => {
  const narrowing = Math.cos(((north + south) / 2) * Math.PI / 180);
  const scale = Math.min(width / ((east - west) * narrowing), height / (north - south));
  const left = x + (width - (east - west) * narrowing * scale) / 2;
  const top = y + (height - (north - south) * scale) / 2;
  return {
    at: (longitude, latitude) => [left + (longitude - west) * narrowing * scale, top + (north - latitude) * scale],
    view: [west, south, east, north, x, y, width, height].join(","),
  };
};
/** Countries or states by their codes, with the outlines they really have (drawLand). */
var Land = ({ codes, map: on, ...rest }) => h("path", Object.assign({ className: "fill-border", "data-land": on.view + "|" + [].concat(codes).join(","), strokeLinejoin: "round" }, rest));
/** A white card. */
var Card = ({ children, className, id, style }) => h("div", { className: cn("bg-background rounded-xl border p-3", className), id, style }, children);
/** Something to pick, or, off, the empty place where one goes. */
var Chip = ({ children, className, id, on = true, style, tone }) => h("span", { className: cn("inline-flex items-center justify-center gap-1 rounded-xl text-sm leading-none font-bold", on ? cn(toneOf(tone).soft, toneOf(tone).text) : "border-muted-foreground/40 border border-dashed", className), id, style: Object.assign({ height: 44, minWidth: 44 }, style || {}) }, on ? children : null);
/** A word on a colored pill. */
var Tag = ({ children, className, id, tone }) => h("span", { className: cn("text-background inline-block rounded-full px-3 py-1 text-sm leading-none font-semibold tabular-nums", toneOf(tone).solid, className), id }, children);

var copied = (value) => JSON.parse(JSON.stringify(value));
var keyOf = (state) => JSON.stringify(Object.fromEntries(Object.entries(state).sort(([a], [b]) => (a < b ? -1 : 1))));
var lineOf = (error) => { const at = /drawing\.js:(\d+)/.exec(String(error && error.stack)); return at ? " @" + at[1] : ""; };
var listOf = (value) => (Array.isArray(value) ? value : []).filter((one) => one && typeof one === "object");

function record(from) {
  const pictures = [];
  const seen = new Map();
  const places = {};
  const done = () => JSON.stringify({
    action: made && made.act ? String(made.act.label) : null,
    cases: listOf(made && made.cases), icons: [...icons], pictures, places, problems,
    start: (made && made.start) || {}, tries: listOf(made && made.tries), wanted: (made && made.pictures) || {},
  });

  if (!made) { note("the program never calls tool({...})"); return done(); }
  for (const need of ["draw", "start"]) if (!made[need]) note("the tool has no " + need);
  if (problems.length) return done();

  /** Runs one of the program's own functions, and says where it failed. */
  const attempt = (where, name, otherwise, work) => {
    try { return work(); } catch (error) { note(where + ": " + name + " fails: " + error.message + lineOf(error)); return otherwise; }
  };

  const picture = (state, where) => {
    const text = attempt(where, "draw", null, () => inside(made.draw(copied(state))));
    if (text === null) return null;
    if (!text) { note(where + ": draw gives nothing"); return null; }
    if (!seen.has(text)) {
      seen.set(text, pictures.length);
      pictures.push(text);
      if (pictures.length > LIMITS.pictures) throw new Error("too many pictures");
    }
    return seen.get(text);
  };

  const play = (state, where) => {
    const film = attempt(where, "the film", null, () => made.act.film(copied(state)));
    if (!Array.isArray(film) || !film.length) { note(where + ": the film is empty"); return { end: state, film: [] }; }
    let end = state;
    const frames = film.map(({ ease, ms, sound, ...changed }, index) => {
      end = Object.assign({}, end, changed);
      return { ms: Math.max(0, Number(ms === undefined ? 300 : ms)), picture: picture(end, where + ", picture " + (index + 1) + " of the film"), sound: sound ? String(sound) : undefined, steady: ease === false || undefined };
    });
    return { end, film: frames };
  };

  const visit = (state) => {
    const key = keyOf(state);
    if (places[key]) return [];
    const where = "at " + key;
    const next = [];
    const place = { film: [], label: "", moves: [], picture: picture(state, where), result: {}, state };
    places[key] = place;

    const lead = (to, id) => {
      if (!to || typeof to !== "object") { note(where + ": “" + id + "” leads nowhere"); return ""; }
      const full = Object.assign({}, made.start, to);
      next.push(full);
      return keyOf(full);
    };

    place.moves = listOf(attempt(where, "moves", [], () => (made.moves ? made.moves(copied(state)) : []))).map((move) => {
      const id = String(move.id);
      const base = { id, label: String(move.says || id) };
      return move.stops
        ? Object.assign(base, { stops: listOf(move.stops).map((stop) => ({ label: String(stop.says || ""), to: lead(stop.to, id) })) })
        : Object.assign(base, { to: lead(move.to, id) });
    });

    const { end, film } = made.act ? play(state, where) : { end: state, film: [] };
    place.film = film;
    place.result = attempt(where, "result", {}, () => (made.result ? made.result(copied(end)) : {})) || {};
    place.label = attempt(where, "says", "", () => String((made.says && made.says(copied(end))) || ""));
    return next;
  };

  try {
    let line = [made.start, ...[...listOf(made.cases), ...listOf(made.tries), ...from].map((state) => Object.assign({}, made.start, state))];
    while (line.length) {
      line = line.flatMap(visit);
      if (Object.keys(places).length > LIMITS.places) break;
    }
  } catch (error) { note(String(error.message)); }

  return done();
}`;
