import { type ShownLesson } from "@/components/catalog-site/library-lessons";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { html, htmlLink } from "@/lib/public/crawler-page";
import { joinSegments, toWords } from "@/lib/public/plain-words";
import { type PublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { type RichBlock, parseRichBlocks } from "@zoonk/learn/rich-text/rich-text-parser";

function drawBlock(block: RichBlock) {
  switch (block.kind) {
    case "code":
      return html`<pre>${block.code}</pre>`;
    case "list":
      return html`<ul>
        ${block.items.map((item) => html`<li>${joinSegments(item)}</li>`)}
      </ul>`;
    case "paragraph":
      return html`${block.lines.map((line) => html`<p>${joinSegments(line)}</p>`)}`;
    case "table":
      return html`<table>
        ${[block.header, ...block.rows].map(
          (row) =>
            html`<tr>
              ${row.map((cell) => html`<td>${joinSegments(cell)}</td>`)}
            </tr>`,
        )}
      </table>`;
    default:
      return block satisfies never;
  }
}

export function drawText(text: string) {
  return parseRichBlocks(text).map((block) => drawBlock(block));
}

export function screenWords(screen: PublicLibraryLesson["firstScreen"]) {
  if (screen?.kind === "text") {
    return drawText(screen.text);
  }

  if (screen?.kind !== "choice") {
    return [];
  }

  return html`${drawText(screen.question)}
    <ul>
      ${screen.options.map(({ text }) => html`<li>${toWords(text)}</li>`)}
    </ul>`;
}

/** Lessons with what their cards say, at the addresses search has: in the course's own language. */
export function lessonList({
  language,
  lessons,
}: {
  language: string;
  lessons: readonly ShownLesson[];
}) {
  return html`<ul>
    ${lessons.map(({ href, picture: { description, screen }, title }) => {
      const line = description ? html`<p>${description}</p>` : "";

      return html`<li>
        ${htmlLink({ name: title, url: getLocalizedUrl({ href, language }) })}
        ${screen ? screenWords(screen) : line}
      </li>`;
    })}
  </ul>`;
}
