import {
  type CompanyLesson,
  type CompanyLessonScreen,
} from "@zoonk/ai/tasks/brands/write-company-lesson";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { type LineRange } from "@zoonk/utils/code-fence";
import { toActionUrl, toShownAddress } from "../lesson-drafts/action-address";
import {
  type CodeBlock,
  type DraftScreen,
  type LessonDraft,
  MAX_GUESSES,
  type ScreenOf,
} from "../lesson-drafts/draft-contract";
import { writePlacePath } from "../lesson-drafts/place-path";
import { type SaidIn, listBold, listCode, saysCode, saysName, toSaid } from "./check-made-up";
import { markNewLines } from "./mark-new-lines";
import { GAP, type Material, type MaterialBlock } from "./material-contract";

type Screen<Type extends CompanyLessonScreen["type"]> = Extract<
  CompanyLessonScreen,
  { type: Type }
>;

type Shows = Screen<"code">["shows"][number];

type Known = {
  blocks: ReadonlyMap<number, MaterialBlock>;
  earlier: readonly MaterialBlock[];
  /** Where a screen can lead besides the addresses in the material. */
  hosts: ReadonlySet<string>;
  pictureIds: readonly string[];
  said: SaidIn;
};

const RANGE = /(?<from>\d+)(?:\s*-\s*(?<to>\d+))?/gu;

function readRanges(written: string, lineCount: number): LineRange[] {
  return [...written.matchAll(RANGE)]
    .map(({ groups }) => {
      const from = Math.max(1, Number(groups?.from));
      return { from, to: Math.min(lineCount, Number(groups?.to ?? from)) };
    })
    .filter(({ from, to }) => from <= to)
    .toSorted((one, other) => one.from - other.from);
}

/** `4-6,7` is one run, so nothing says that lines were left out between them. */
function joinRanges(ranges: readonly LineRange[]): LineRange[] {
  return ranges.reduce<LineRange[]>((joined, range) => {
    const last = joined.at(-1);

    if (last && range.from <= last.to + 1) {
      last.to = Math.max(last.to, range.to);
    } else {
      joined.push({ ...range });
    }

    return joined;
  }, []);
}

/** The lines named, copied from the block, and where each now is. */
function copyLines(code: string, written: string): { code: string; moveTo: Map<number, number> } {
  const lines = code.split("\n");
  const asked = joinRanges(readRanges(written, lines.length));
  const ranges = asked.length > 0 ? asked : [{ from: 1, to: lines.length }];
  const copied: string[] = [];
  const moveTo = new Map<number, number>();

  for (const [index, { from, to }] of ranges.entries()) {
    if (index > 0) {
      copied.push(GAP);
    }

    for (let line = from; line <= to; line += 1) {
      copied.push(lines[line - 1] ?? "");
      moveTo.set(line, copied.length);
    }
  }

  return { code: copied.join("\n"), moveTo };
}

const listLines = ({ from, to }: LineRange): number[] =>
  Array.from({ length: to - from + 1 }, (_, offset) => from + offset);

function moveRanges(
  ranges: readonly LineRange[],
  moveTo: ReadonlyMap<number, number>,
): LineRange[] {
  return joinRanges(
    ranges
      .flatMap((range) => listLines(range))
      .flatMap((line) => moveTo.get(line) ?? [])
      .map((line) => ({ from: line, to: line })),
  );
}

function toFile(shows: Shows, block: MaterialBlock, { earlier, said }: Known): CodeBlock {
  const { code, moveTo } = copyLines(block.code, shows.lines);
  const file = shows.file.trim();
  const name = block.name || (file && saysCode(said, file) ? file : "");
  const before = earlier.find((other) => name && other.name === name);
  const isWhole = moveTo.size === block.code.split("\n").length;

  // Which lines are new is a fact about two files, so nobody is asked.
  const marked =
    isWhole && before && before.number !== block.number
      ? markNewLines({ after: block.code, before: before.code })
      : moveRanges(readRanges(shows.marked, block.code.split("\n").length), moveTo);

  return { code, id: "", language: block.language, marked, name, type: "file" };
}

/** The rows named, under the table's own names. */
function toTable({ rows = [] }: MaterialBlock, written: string): CodeBlock {
  const [header = [], ...body] = rows;
  const asked = new Set(readRanges(written, rows.length).flatMap((range) => listLines(range)));
  const picked = body.filter((_, index) => asked.has(index + 2));

  return {
    header,
    id: "",
    rows: (picked.length > 0 ? picked : body).map((cells, index) => ({ cells, id: String(index) })),
    type: "table",
  };
}

function toBlocks(shows: readonly Shows[], known: Known, isFirst: boolean): CodeBlock[] {
  const blocks: CodeBlock[] = [];

  for (const one of shows) {
    const block = known.blocks.get(one.code);
    const last = blocks.at(-1);

    if (block?.kind === "table") {
      blocks.push(toTable(block, one.lines));
    } else if (block?.kind === "commands") {
      const { code } = copyLines(block.code, one.lines);
      // Someone copies them, so nothing marks where some were left out.
      const commands = code.replaceAll(`\n${GAP}\n`, "\n");
      blocks.push({ commands, id: "", output: "", type: "terminal" });
    } else if (block?.kind === "output" || block?.kind === "text") {
      const { code } = copyLines(block.code, one.lines);

      if (last?.type === "terminal" && last.output === "") {
        last.output = code;
      } else if (block.kind === "text" && !isFirst) {
        // Words to paste, such as a prompt, which have a button to copy them.
        blocks.push({ code, id: "", language: "", marked: [], name: "", type: "file" });
      } else {
        blocks.push({ commands: "", id: "", output: code, type: "terminal" });
      }
    } else if (block) {
      blocks.push(toFile(one, block, known));
    }
  }

  return blocks.map((block, index) => ({ ...block, id: String(index) }));
}

function toLink(
  link: Screen<"code">["link"],
  { hosts, said }: Pick<Known, "hosts" | "said">,
): ScreenOf<"code">["link"] {
  const url = link && toActionUrl(link.url);

  if (!link || !url) {
    return null;
  }

  const isTheirs = URL.canParse(url) && hosts.has(new URL(url).hostname);

  return isTheirs || saysCode(said, link.url)
    ? { label: link.label, url: toShownAddress(url) }
    : null;
}

/**
 * Bold is for the product's own names: what the material writes as code stays code, and words it
 * doesn't have stay as plain words.
 */
function keepNames(text: string, said: SaidIn): string {
  const line = listBold(text)
    .filter((name) => said.code.has(name))
    .reduce((words, code) => words.replaceAll(`**${code}**`, `\`${code}\``), text);

  return listBold(line).every((name) => saysName(said, name)) ? line : withoutBold(line);
}

function toCodeScreen(screen: Screen<"code">, known: Known, isFirst: boolean): DraftScreen | null {
  const blocks = toBlocks(screen.shows, known, isFirst);
  const isKnown = (text: string) => listCode(text).every((code) => saysCode(known.said, code));

  return blocks.length === 0
    ? null
    : {
        blocks,
        fixes: screen.fixes
          .filter(({ fix, says }) => fix && says && isKnown(says) && isKnown(fix))
          .map(({ fix, says }, index) => ({
            fix: keepNames(fix, known.said),
            id: String(index),
            says: keepNames(says, known.said),
          })),
        id: crypto.randomUUID(),
        link: toLink(screen.link, known),
        text: keepNames(screen.line, known.said),
        type: "code",
        why: keepNames(screen.why, known.said),
      };
}

function toPictureScreen(screen: Screen<"picture">, known: Known, isFirst: boolean): DraftScreen {
  const pictureId = known.pictureIds[screen.picture - 1] ?? null;

  return {
    alt: pictureId ? screen.shows : "",
    frame: null,
    id: crypto.randomUUID(),
    link: toLink(screen.link, known),
    pictureId,
    place: null,
    ring: pictureId && !isFirst ? screen.press : null,
    text: pictureId ? screen.line : keepNames(screen.line, known.said),
    type: "picture",
  };
}

/** Drawn from the material's own names: one it never says waits for a picture instead. */
function toPlaceScreen(screen: Screen<"place">, { said, ...known }: Known): DraftScreen {
  const { kind, label, line, path, value } = screen;
  // An option goes by its own name, under its setting's.
  const isOption = kind === "choose" && value !== "" && saysName(said, value);
  const name = isOption ? value : label;
  const places = isOption ? [...path, label] : path;

  const shared = {
    id: crypto.randomUUID(),
    link: toLink(screen.link, { ...known, said }),
    text: keepNames(line, said),
  };

  if (kind === "run" && saysCode(said, label)) {
    const commands = label.replaceAll("`", "");
    const block: CodeBlock = { commands, id: "0", output: "", type: "terminal" };
    return { ...shared, blocks: [block], fixes: [], type: "code", why: "" };
  }

  return {
    ...shared,
    alt: "",
    frame: null,
    pictureId: null,
    place:
      name && kind !== "run" && saysName(said, name)
        ? {
            kind,
            label: name,
            path: writePlacePath(places.filter((place) => saysName(said, place))),
            value: kind === "type" && saysName(said, value) ? value : "",
          }
        : null,
    ring: null,
    type: "picture",
  };
}

function toGuess(screen: Screen<"guess">): DraftScreen | null {
  const right = screen.options.filter(({ isRight }) => isRight).length;
  const count = screen.options.length;

  return right === 1 && count > 1 && count <= MAX_GUESSES
    ? {
        id: crypto.randomUUID(),
        options: screen.options.map(({ isRight, text }, index) => ({
          id: String(index),
          isCorrect: isRight,
          text,
        })),
        question: screen.question,
        reveal: screen.reveal,
        type: "try",
      }
    : null;
}

function toScreen(screen: CompanyLessonScreen, known: Known, index: number): DraftScreen | null {
  switch (screen.type) {
    case "code":
      return toCodeScreen(screen, known, index === 0);
    case "picture":
      return toPictureScreen(screen, known, index === 0);
    case "place":
      return toPlaceScreen(screen, known);
    case "guess":
      return toGuess(screen);
    default:
      return screen satisfies never;
  }
}

/** A guess comes right before the screen that shows its answer, so one with nothing after it goes. */
function withoutLooseGuess(screens: readonly DraftScreen[]): DraftScreen[] {
  return screens.filter((screen, index) => {
    const next = screens[index + 1];
    return screen.type !== "try" || (next !== undefined && next.type !== "try");
  });
}

export type LessonPlace = Pick<LessonDraft, "language" | "problemId" | "productId" | "title">;

/** What a model wrote, with the material's own lines in the places it named. */
export function toWrittenDraft({
  earlier,
  lesson,
  material,
  pictureIds,
  place,
  website,
}: {
  earlier: readonly MaterialBlock[];
  lesson: CompanyLesson;
  material: Material;
  pictureIds: readonly string[];
  place: LessonPlace;
  website: string | null;
}): LessonDraft {
  const all = [...material.blocks, ...earlier];
  const addresses = [website, ...material.pages.map(({ url }) => url)];

  const known: Known = {
    blocks: new Map(all.map((block) => [block.number, block])),
    earlier,
    hosts: new Set(
      addresses.flatMap((url) => (url && URL.canParse(url) ? new URL(url).hostname : [])),
    ),
    pictureIds,
    said: toSaid({ ...material, blocks: all }),
  };

  return {
    action: { label: lesson.button, url: website ? toShownAddress(website) : "" },
    cover: null,
    kind: "howTo",
    language: place.language,
    problemId: place.problemId,
    productId: place.productId,
    screens: withoutLooseGuess(
      lesson.screens.flatMap((screen, index) => toScreen(screen, known, index) ?? []),
    ),
    title: place.title.trim() || lesson.title,
  };
}
