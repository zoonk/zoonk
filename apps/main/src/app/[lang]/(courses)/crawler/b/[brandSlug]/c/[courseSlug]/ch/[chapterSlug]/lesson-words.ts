import { type ShownLesson } from "@/components/catalog-site/library-lessons";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { html, htmlLink } from "@/lib/public/crawler-page";
import { type PublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { parseRichInline } from "@zoonk/learn/rich-text/rich-text-parser";

/** A lesson's marks go, except around its formulas: these readers know LaTeX. */
export function toWords(text: string): string {
  return parseRichInline(text)
    .map((segment) =>
      segment.kind === "math" || segment.kind === "displayMath"
        ? `$${segment.text}$`
        : segment.text,
    )
    .join("");
}

export function paragraphs(text: string) {
  return text.split("\n").flatMap((line) => (line.trim() ? html`<p>${toWords(line)}</p>` : []));
}

/** How a lesson opens: the words on its first screen, or what that asks. */
export function screenWords(screen: PublicLibraryLesson["firstScreen"]) {
  if (screen?.kind === "text") {
    return paragraphs(screen.text);
  }

  if (screen?.kind !== "choice") {
    return [];
  }

  return html`${paragraphs(screen.question)}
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
