// Draws a numbers card from a set's data file (see next-16-5.js):
//   card.html?card=<data file>&lang=en&fmt=16x9&scheme=dark
// window.__ready resolves to the problems found once the fonts are in: a block whose words overflow it
// or anything that reaches past the card's margins. render.mts refuses a card with any.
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
  if (before === 0) {
    throw new Error(`A row going from 0 to ${after} has no percent change: show it another way`);
  }
  const percent = ((after - before) / before) * 100;
  // A nudge past float noise, so 0.5 and 2.5 round up as written.
  const rounded = Math.round(Math.abs(percent) + 1e-9);
  return rounded === 0 ? "0%" : `${percent < 0 ? MINUS : "+"}${rounded}%`;
}

/** The widest of these elements' content, for a column every row shares. */
function widest(nodes, floor) {
  return `${Math.max(floor, ...[...nodes].map((node) => Math.ceil(node.scrollWidth)))}px`;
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
    `<div class="bar ${side}"><div class="fill" data-value="${n}"></div><span class="val">${value(n)}</span></div>`;

  card.querySelector(".legend").innerHTML = copy.series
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

  const stats = copy.stats ?? [];
  card.classList.toggle("no-stats", stats.length === 0);
  card.style.setProperty("--stat-count", String(Math.max(stats.length, 1)));
  card.querySelector(".stats").innerHTML = stats
    .map(
      ({ value: big, what }) =>
        `<div class="stat"><div class="num">${big}</div><div class="what">${what}</div></div>`,
    )
    .join("");

  card.style.setProperty("--label-width", widest(card.querySelectorAll(".label"), 112));
  card.style.setProperty("--delta-width", widest(card.querySelectorAll(".delta"), 92));

  // Every bar shares one track: the row's bar area less room for the widest value, so a longer
  // value label never shrinks its own bar.
  const values = card.querySelectorAll(".val");
  const gap = parseFloat(getComputedStyle(card.querySelector(".bar")).columnGap) || 0;
  const track = card.querySelector(".bars").clientWidth - parseFloat(widest(values, 0)) - gap;
  for (const fill of card.querySelectorAll(".fill")) {
    const amount = Number(fill.dataset.value);
    // A tiny value still shows a mark, so only a real zero has no bar.
    fill.style.width = `${Math.max((amount / max) * track, amount > 0 ? 2 : 0)}px`;
  }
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
  // The chart and the numbers keep clear of the footnote and the logo, not only of the margins.
  const footer = [...card.querySelectorAll("footer > *")].map((node) =>
    node.getBoundingClientRect(),
  );
  const CLEARANCE = 12;
  const near = (a, b) =>
    a.left < b.right + CLEARANCE &&
    b.left < a.right + CLEARANCE &&
    a.top < b.bottom + CLEARANCE &&
    b.top < a.bottom + CLEARANCE;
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
    if (node.matches(".chart-head, .row, .stat") && footer.some((part) => near(rect, part))) {
      found.push(`${name} "${text}" runs into the footer`);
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
