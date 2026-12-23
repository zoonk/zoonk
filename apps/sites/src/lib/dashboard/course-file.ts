import { type ExportedCourse, type ExportedLine } from "@zoonk/core/brands/courses/export-course";
import { toBoldParts } from "@zoonk/utils/bold-parts";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";

const STYLE =
  "body{font:16px/1.6 system-ui,sans-serif;max-width:42rem;margin:3rem auto;padding:0 1.25rem;color:#111}h1{font-size:2rem}h2{font-size:1.4rem;margin-top:3rem}h3{font-size:1.15rem;margin-top:2.25rem;border-top:1px solid #ddd;padding-top:1.5rem}h4{font-size:1rem;margin:1.5rem 0 .25rem}p{white-space:pre-line}ul{list-style:none;padding:0}li{padding-inline-start:1.75rem;position:relative}li::before{content:'○';position:absolute;inset-inline-start:0}li.right::before{content:'✓'}li.right{font-weight:600}li.mistake::before{content:'✗'}li.mistake{font-weight:600}img{max-width:100%;border-radius:12px}@media print{h3{break-after:avoid}}";

const ENTITIES: Record<string, string> = {
  '"': "&quot;",
  "&": "&amp;",
  "'": "&#39;",
  "<": "&lt;",
  ">": "&gt;",
};

function escapeHtml(text: string): string {
  return text.replaceAll(/["&'<>]/gu, (character) => ENTITIES[character] ?? character);
}

function toRichText(text: string): string {
  return toBoldParts(text)
    .map((part) =>
      part.isBold ? `<strong>${escapeHtml(part.text)}</strong>` : escapeHtml(part.text),
    )
    .join("");
}

function toLine({ isRight, role, text }: ExportedLine): string {
  if (role === "title") {
    return `<h4>${toRichText(text)}</h4>`;
  }

  if (role === "text") {
    return `<p>${toRichText(text)}</p>`;
  }

  const look = role === "step" ? "mistake" : "right";
  return `<ul><li${isRight ? ` class="${look}"` : ""}>${toRichText(text)}</li></ul>`;
}

/** Only a picture anyone may open: a file kept for years can't carry a private one. */
function toPicture(picture: { alt: string; url: string } | null): string {
  const isPublic =
    picture !== null &&
    URL.canParse(picture.url) &&
    PUBLIC_IMAGE_HOSTS.some((host) => host === new URL(picture.url).hostname);

  return isPublic
    ? `<p><img src="${escapeHtml(picture.url)}" alt="${escapeHtml(picture.alt)}"></p>`
    : "";
}

/** A course as one page that opens in any browser, prints, and pastes into a document. */
export function toCourseFile({ chapters, description, language, title }: ExportedCourse): string {
  const body = chapters.map((chapter) => {
    const lessons = chapter.lessons.map((lesson) => {
      const screens = lesson.screens.map(
        ({ lines, picture }) => lines.map((line) => toLine(line)).join("\n") + toPicture(picture),
      );

      return `<h3>${escapeHtml(lesson.title)}</h3>\n${screens.join("\n")}`;
    });

    return `<h2>${escapeHtml(chapter.title)}</h2>\n${lessons.join("\n")}`;
  });

  return `<!doctype html>
<html lang="${escapeHtml(language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
${description ? `<p>${escapeHtml(description)}</p>` : ""}
${body.join("\n")}
</body>
</html>
`;
}
