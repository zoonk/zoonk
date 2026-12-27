import { type Packet, type PacketOutput } from "@/lib/comparisons/schemas";
import { logWarning } from "@zoonk/utils/logger";
import { genericValue } from "./generic-output";
import { type Html, html } from "./html";
import { type OutputRenderer, type Section } from "./output-renderer";
import { genericRenderer, rendererFor } from "./renderers";
import { richText } from "./rich-text";

type Pair = Packet["pairs"][number];
type Side = "A" | "B";
type Row = { a: Section | null; b: Section | null; label: string; note: Html | null };

/** A pair whose text is this short stacks A over B on a phone instead of switching. */
const SHORT_PAIR = 2500;

function textSections({
  input,
  output,
  renderer,
}: {
  input: Record<string, unknown>;
  output: string;
  renderer: OutputRenderer;
}): Section[] {
  try {
    return renderer.sections({ input, output });
  } catch (error) {
    logWarning(
      "This output couldn't be drawn by its task's view; it's shown as plain fields.",
      error,
    );

    return genericRenderer.sections({ input, output });
  }
}

function outputSections({
  audit,
  images,
  input,
  output,
  renderer,
}: {
  audit: boolean;
  images: Map<string, string>;
  input: Record<string, unknown>;
  output: PacketOutput;
  renderer: OutputRenderer;
}): Section[] {
  if (typeof output === "string") {
    return textSections({ input, output, renderer });
  }

  return [
    {
      body: html`<img class="picture" alt="" src="${images.get(output.image) ?? ""}" />`,
      label: `Picture · tap to enlarge${audit ? "" : " and flip"}`,
    },
  ];
}

function keyedRows(a: Section[], b: Section[]): Row[] {
  const keys = [...new Set([...a, ...b].map((section) => section.key ?? ""))];

  return keys.map((key) => {
    const left = a.find((section) => section.key === key) ?? null;
    const right = b.find((section) => section.key === key) ?? null;
    return { a: left, b: right, label: left?.label ?? right?.label ?? key, note: null };
  });
}

/** Lines A and B up by key when every part has one, otherwise by position, with the case's note per position. */
function rows({ a, b, notes }: { a: Section[]; b: Section[]; notes: (Html | null)[] }): Row[] {
  if ([...a, ...b].every((section) => section.key !== undefined)) {
    return keyedRows(a, b);
  }

  return Array.from({ length: Math.max(a.length, b.length) }, (_, index) => {
    const left = a[index] ?? null;
    const right = b[index] ?? null;

    return {
      a: left,
      b: right,
      label: left?.label ?? right?.label ?? "",
      note: notes[index] ?? null,
    };
  });
}

function card({ audit, row, side }: { audit: boolean; row: Row; side: Side }): Html {
  const section = side === "A" ? row.a : row.b;

  return html`<article class="side" data-side="${side}">
    <div class="card-top">
      ${!audit && html`<span class="badge">${side}</span>`}<button
        type="button"
        class="flag"
        data-side="${side}"
        data-place="${row.label}"
      >
        Flag
      </button>
    </div>
    ${section ? section.body : html`<p class="meta">Nothing here</p>`}
  </article>`;
}

function rowView({ audit, row }: { audit: boolean; row: Row }): Html {
  return html`<div class="row">
    <p class="rowlabel">${row.label}</p>
    ${row.note}
    <div class="pair">
      ${card({ audit, row, side: "A" })}${!audit && card({ audit, row, side: "B" })}
    </div>
  </div>`;
}

function voteView({ audit, last }: { audit: boolean; last: boolean }): Html {
  return html`<div class="vote">
    ${
      audit
        ? html`<p class="q">Anything wrong with this answer?</p>`
        : html`<p class="q">Which one serves the learner better?</p>
            <div class="choices">
              <button type="button" data-choice="A">A is better</button
              ><button type="button" data-choice="tie">About the same</button
              ><button type="button" data-choice="B">B is better</button>
            </div>`
    }${
      !audit &&
      html`<label class="why-label"
        >Why? <span class="meta">Optional</span><textarea class="why" rows="2"></textarea>
      </label>`
    }
    <ul class="flags"></ul>
    <p class="meta hint">To note a problem, press Flag on the part where you saw it.</p>
    <button type="button" class="next primary">${last ? "See my result" : "Next case"}</button>
  </div>`;
}

function caseHeader({
  input,
  position,
  renderer,
}: {
  input: Record<string, unknown>;
  position: string;
  renderer: OutputRenderer;
}): Html {
  const header = renderer.header?.(input);

  return html`<p class="eyebrow">${[position, ...(header?.facts ?? [])].join(" · ")}</p>
    ${
      header &&
      html`<h2>${header.title}</h2>
        ${header.note}`
    }
    <details class="input">
      <summary>Everything the task was given</summary>
      ${genericValue(input)}
    </details>`;
}

/** The case's own lines open; the reading notes every case of the task shares, folded under them. */
function expectationsView(expectations: string): Html {
  const [own = "", ...shared] = expectations.trim().split(/\n\s*\n/u);

  return html`<details class="must" open>
    <summary>What this must get right</summary>
    ${richText(own)}${
      shared.length > 0 &&
      html`<details class="more">
        <summary>How to read the rest</summary>
        ${richText(shared.join("\n\n"))}
      </details>`
    }
  </details>`;
}

function textLength(sections: Section[]): number {
  return sections.reduce((total, section) => total + section.body.markup.length, 0);
}

/** One case of the blind read: what it must get right, then A and B part by part, then the choice. */
export function caseView({
  images,
  index,
  pair,
  taskId,
  total,
}: {
  images: Map<string, string>;
  index: number;
  pair: Pair;
  taskId: string;
  total: number;
}): Html {
  const renderer = rendererFor(taskId);
  const audit = pair.B === null;
  const a = outputSections({ audit, images, input: pair.input, output: pair.A, renderer });

  const b =
    pair.B === null
      ? []
      : outputSections({ audit, images, input: pair.input, output: pair.B, renderer });

  const notes = renderer.rowNotes?.(pair.input) ?? [];
  const short = audit || textLength([...a, ...b]) < SHORT_PAIR;

  return html`<section
    class="case${short ? " short" : ""}"
    data-case="${index}"
    data-show="A"
    ${index > 0 && html` hidden`}
  >
    ${caseHeader({ input: pair.input, position: `Case ${index + 1} of ${total}`, renderer })}${expectationsView(pair.expectations)}${!short && html`<div class="switch"><button type="button" data-show="A">Read A</button><button type="button" data-show="B">Read B</button></div>`}
    <div class="rows">${rows({ a, b, notes }).map((row) => rowView({ audit, row }))}</div>
    ${!short && html`<button type="button" class="now-b">Now read B</button>`}${voteView({ audit, last: index === total - 1 })}
  </section>`;
}
