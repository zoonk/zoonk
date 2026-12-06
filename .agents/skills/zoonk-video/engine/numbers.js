// Draws a numbers card from a set's data file (see films/next-16-5/numbers.js):
//   numbers.html?card=../films/<set>/numbers.js&lang=en&fmt=16x9&scheme=dark
// window.__ready resolves to the problems found once the fonts are in: a block whose words overflow it
// or anything that reaches past the card's margins. scripts/numbers.mjs refuses a card with any.
const SIZES = { "16x9": [1600, 900], "4x5": [1080, 1350] };
const LOCALES = { en: "en-US", pt: "pt-BR" };
const MINUS = "−";

const params = new URLSearchParams(location.search);
const lang = params.get("lang") ?? "en";
const fmt = params.get("fmt") ?? "16x9";
const scheme = params.get("scheme") ?? "dark";

function load(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Can't load ${src}`));
    document.head.append(script);
  });
}

/** The change from before to after, rounded half away from zero, as the card prints it. */
function change(before, after) {
  const percent = (after / before - 1) * 100;
  const rounded = Math.round(Math.abs(percent));
  return rounded === 0 ? "0%" : `${percent < 0 ? MINUS : "+"}${rounded}%`;
}

function draw(data) {
  const copy = data.copy[lang];
  if (!copy) throw new Error(`${data.name} has no copy for "${lang}"`);
  const [width, height] = SIZES[fmt];
  const card = document.getElementById("card");
  Object.assign(card.style, { width: `${width}px`, height: `${height}px` });
  Object.assign(card.dataset, { fmt, scheme });

  for (const node of card.querySelectorAll("[data-copy]")) {
    node.innerHTML = copy[node.dataset.copy] ?? "";
  }
  // Each line of the title is a sentence: it wraps on its own, balanced, when the format is narrow.
  const title = card.querySelector("h1");
  title.innerHTML = copy.title
    .split(/<br\s*\/?>/)
    .map((line) => `<span class="line">${line}</span>`)
    .join("");

  const number = new Intl.NumberFormat(LOCALES[lang], {
    maximumFractionDigits: data.digits ?? 1,
    minimumFractionDigits: data.digits ?? 1,
  });
  const value = (n) => `${number.format(n)}${data.unit ? ` ${data.unit}` : ""}`;
  const max = Math.max(...data.rows.flatMap((row) => [row.before, row.after]));
  const bar = (side, n) =>
    `<div class="bar ${side}"><div class="fill" style="width:${(n / max) * 82}%"></div><span class="val">${value(n)}</span></div>`;

  card.querySelector(".legend").innerHTML = data.series
    .map((name, i) => `<span><i class="swatch ${i ? "after" : "before"}"></i>${name}</span>`)
    .join("");
  card.querySelector(".rows").innerHTML = data.rows
    .map(
      (row) => `<div class="row">
        <div class="label">${copy.rows[row.key] ?? row.key}</div>
        <div class="bars">${bar("before", row.before)}${bar("after", row.after)}</div>
        <div class="delta">${change(row.before, row.after)}</div>
      </div>`,
    )
    .join("");

  const stats = data.stats ?? [];
  card.classList.toggle("no-stats", stats.length === 0);
  card.style.setProperty("--stat-count", String(Math.max(stats.length, 1)));
  card.querySelector(".stats").innerHTML = stats
    .map(
      (stat, i) =>
        `<div class="stat"><div class="num">${stat}</div><div class="what">${copy.stats[i]}</div></div>`,
    )
    .join("");

  const labels = [...card.querySelectorAll(".label")];
  const widest = Math.max(...labels.map((label) => label.scrollWidth));
  card.style.setProperty("--label-width", `${Math.max(112, Math.ceil(widest))}px`);
}

function problems() {
  const card = document.getElementById("card");
  const style = getComputedStyle(card);
  const box = card.getBoundingClientRect();
  const inner = {
    bottom: box.bottom - parseFloat(style.paddingBottom),
    left: box.left + parseFloat(style.paddingLeft),
    right: box.right - parseFloat(style.paddingRight),
    top: box.top + parseFloat(style.paddingTop),
  };
  const found = [];
  for (const node of card.querySelectorAll("header *, .body *, footer *")) {
    if (getComputedStyle(node).display === "inline") continue;
    const name = node.className || node.tagName.toLowerCase();
    const text = node.textContent.trim().slice(0, 40);
    if (node.scrollWidth > node.clientWidth + 1 && node.clientWidth > 0) {
      found.push(`${name} "${text}" overflows its box`);
    }
    const rect = node.getBoundingClientRect();
    if (rect.width === 0) continue;
    for (const side of ["top", "left"]) {
      if (rect[side] < inner[side] - 1) found.push(`${name} "${text}" crosses the ${side} margin`);
    }
    for (const side of ["bottom", "right"]) {
      if (rect[side] > inner[side] + 1) found.push(`${name} "${text}" crosses the ${side} margin`);
    }
  }
  return [...new Set(found)];
}

window.__ready = (async () => {
  if (!SIZES[fmt]) throw new Error(`fmt ${fmt}: use ${Object.keys(SIZES).join(", ")}`);
  await load(params.get("card"));
  draw(window.NUMBERS);
  await document.fonts.ready;
  draw(window.NUMBERS);
  return problems();
})();
