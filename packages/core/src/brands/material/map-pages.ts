import { chunk } from "@zoonk/utils/chunk";
import { listLeftOut } from "./check-missing";
import { type SourcePage } from "./order-pages";
import { type PagePart, splitAtHeadings } from "./page-parts";
import { listPictures } from "./page-pictures";
import { takeVideo } from "./page-video";
import { readMaterial } from "./read-material";

const MOST_OPENING = 280;
const MOST_FILES = 8;
/** Commands typed one after another share a screen this far. */
const COMMANDS_A_SCREEN = 3;

const countOf = (count: number, one: string) =>
  count > 0 && `${count} ${one}${count > 1 ? "s" : ""}`;

function countScreens(files: number, commands: readonly unknown[]): string {
  // One more shows what someone ends with.
  return `at least ${files + chunk(commands, COMMANDS_A_SCREEN).length + 1} screens`;
}

/** Blank for words alone. */
function toHolds(text: string): string {
  const { blocks } = readMaterial([{ text, title: "", url: null }]);

  const unsaid = new Set(
    listLeftOut({ material: { blocks }, screens: [] }).flatMap(({ block, reason }) =>
      reason === "unsaid" ? block : [],
    ),
  );

  const needed = blocks.filter(({ number }) => unsaid.has(number));
  const files = [...new Set(needed.map(({ name }) => name).filter(Boolean))];
  const commands = needed.filter(({ kind }) => kind === "commands");

  const pictures = listPictures(text).length;

  return files.length + commands.length + pictures === 0
    ? ""
    : [
        files.length > 0 && `files ${files.slice(0, MOST_FILES).join(", ")}`,
        countOf(commands.length, "command block"),
        countOf(pictures, "picture"),
        countScreens(files.length, commands),
      ]
        .filter(Boolean)
        .join("; ");
}

function toOpening(text: string): string {
  const { pages } = readMaterial([{ text, title: "", url: null }]);

  const words = pages.flatMap(({ pieces }) =>
    pieces.flatMap((piece) => ("words" in piece ? piece.words : [])),
  );

  return words
    .join(" ")
    .replaceAll(/^#+\s.*$/gmu, "")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .slice(0, MOST_OPENING);
}

function toPartLine(page: number, part: PagePart, index: number): string {
  const holds = toHolds(part.text);
  return `  ${page}.${index + 1} ${part.title || "(before any heading)"}${holds && ` (${holds})`}`;
}

type Mapped = Pick<SourcePage, "text" | "title">;

/**
 * What a model sorts into lessons: each page by its number, never its whole text. Those beside the
 * course come after its own.
 */
export function mapPages(pages: readonly Mapped[], beside: readonly Mapped[] = []): string {
  return [...pages, ...beside]
    .map(({ text: written, title }, index) => {
      const { text } = takeVideo(written);

      return [
        `[page ${index + 1}${index < pages.length ? "" : ", beside"}] ${title}`,
        `  Holds: ${toHolds(text) || "words alone"}`,
        `  Starts: ${toOpening(text)}`,
        ...splitAtHeadings(text).map((part, at) => toPartLine(index + 1, part, at)),
      ].join("\n");
    })
    .join("\n\n");
}
