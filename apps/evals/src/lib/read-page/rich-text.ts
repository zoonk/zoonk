import { renderMathMarkup } from "@zoonk/learn/rich-text/math-markup";
import { type RichBlock, parseRichBlocks } from "@zoonk/learn/rich-text/rich-text-parser";
import { type Html, html, raw } from "./html";

type RichInlineSegment = Extract<RichBlock, { kind: "paragraph" }>["lines"][number][number];

function segment(part: RichInlineSegment): Html {
  if (part.kind === "math" || part.kind === "displayMath") {
    return raw(renderMathMarkup({ displayMode: part.kind === "displayMath", text: part.text }));
  }

  if (part.kind === "bold") {
    return html`<strong>${part.text}</strong>`;
  }

  if (part.kind === "italic") {
    return html`<em>${part.text}</em>`;
  }

  return part.kind === "code" ? html`<code>${part.text}</code>` : html`${part.text}`;
}

function line(parts: RichInlineSegment[]): Html {
  return html`${parts.map((part) => segment(part))}`;
}

function block(item: RichBlock): Html {
  switch (item.kind) {
    case "code":
      return html`<pre><code>${item.code}</code></pre>`;
    case "list":
      return item.start === null
        ? html`<ul>
            ${item.items.map((entry) => html`<li>${line(entry)}</li>`)}
          </ul>`
        : html`<ol start="${item.start}">
            ${item.items.map((entry) => html`<li>${line(entry)}</li>`)}
          </ol>`;
    case "paragraph":
      return html`<p>
        ${item.lines.map((entry, index) => html`${index > 0 && raw("<br>")}${line(entry)}`)}
      </p>`;
    case "table":
      return html`<table>
        <thead>
          <tr>
            ${item.header.map((cell) => html`<th>${line(cell)}</th>`)}
          </tr>
        </thead>
        <tbody>
          ${item.rows.map(
            (row) =>
              html`<tr>
                ${row.map((cell) => html`<td>${line(cell)}</td>`)}
              </tr>`,
          )}
        </tbody>
      </table>`;
    default:
      return item satisfies never;
  }
}

/** Text the way the lesson player reads it: emphasis, lists, tables, code and formulas. */
export function richText(text: string | null | undefined): Html {
  return text ? html`${parseRichBlocks(text).map((item) => block(item))}` : raw("");
}

/** One line of the player's inline markup, for labels and options. */
export function richLine(text: string | null | undefined): Html {
  const blocks = text ? parseRichBlocks(text) : [];
  const [first] = blocks;

  return blocks.length === 1 && first?.kind === "paragraph"
    ? html`${first.lines.map((entry, index) => html`${index > 0 && raw("<br>")}${line(entry)}`)}`
    : html`${blocks.map((item) => block(item))}`;
}
