import { type LessonLine } from "@zoonk/ai/tasks/brands/translate-company-lesson";
import { readBarValue, writeBarValue } from "../../lesson-drafts/bar-value";
import {
  type CodeBlock,
  type DraftScreen,
  type LessonDraft,
  type ScreenOf,
} from "../../lesson-drafts/draft-contract";

type Write = (kind: LessonLine["kind"], text: string) => string;

/** “days”, “per month”. “h” and “km” are the same everywhere. */
const HAS_WORD = /\p{L}{3}/u;

/** What the number counts, when that's in words, and the number as it was. */
function writeUnit(value: string, { language, write }: { language: string; write: Write }) {
  const read = readBarValue({ language, value });

  return read && HAS_WORD.test(read.unit)
    ? writeBarValue({ ...read, language, unit: write("bar", read.unit) })
    : value;
}

function writeWay(way: ScreenOf<"compare">["ours"], write: Write) {
  const name = write("name", way.name);
  return { goodFor: write("goodFor", way.goodFor), name, stopsAt: write("stopsAt", way.stopsAt) };
}

/** What a terminal prints, set as code from end to end, is the same in every language. */
const CODE_ALONE = /^`[^`]+`$/u;

const writeCell = (cell: string, write: Write) =>
  CODE_ALONE.test(cell) ? cell : write("line", cell);

/** Code is the same in every language, and a table is words. */
function writeBlock(block: CodeBlock, write: Write): CodeBlock {
  return block.type === "table"
    ? {
        ...block,
        header: block.header.map((name) => writeCell(name, write)),
        rows: block.rows.map((row) => ({
          ...row,
          cells: row.cells.map((cell) => writeCell(cell, write)),
        })),
      }
    : block;
}

function writeLink(link: ScreenOf<"picture">["link"], write: Write) {
  return link && { ...link, label: write("button", link.label) };
}

function writeNamed(
  screen: DraftScreen,
  { language, write }: { language: string; write: Write },
): DraftScreen {
  const written = writeScreen(screen, { language, write });

  return "question" in written || !written.name
    ? written
    : { ...written, name: write("step", written.name) };
}

function writeScreen(
  screen: DraftScreen,
  { language, write }: { language: string; write: Write },
): DraftScreen {
  switch (screen.type) {
    case "words": {
      const text = write("line", screen.text);
      return { ...screen, link: writeLink(screen.link, write), text };
    }
    case "picture": {
      const text = write("line", screen.text);

      return {
        ...screen,
        alt: write("alt", screen.alt),
        link: writeLink(screen.link, write),
        text,
      };
    }
    case "code": {
      const text = write("line", screen.text);
      const blocks = screen.blocks.map((block) => writeBlock(block, write));

      const fixes = screen.fixes.map((row) => ({
        ...row,
        fix: write("line", row.fix),
        says: writeCell(row.says, write),
      }));

      const why = write("line", screen.why);
      return { ...screen, blocks, fixes, link: writeLink(screen.link, write), text, why };
    }
    case "bars": {
      const text = write("line", screen.text);

      const bars = screen.bars.map((bar) => {
        const name = write("bar", bar.name);
        return { ...bar, name, value: writeUnit(bar.value, { language, write }) };
      });

      return { ...screen, bars, source: write("bar", screen.source), text };
    }
    case "compare": {
      const text = write("line", screen.text);
      const others = screen.others.map((way) => ({ ...way, ...writeWay(way, write) }));
      return { ...screen, others, ours: writeWay(screen.ours, write), text };
    }
    case "sort": {
      const question = write("question", screen.question);
      const groups = screen.groups.map((row) => ({ ...row, name: write("answer", row.name) }));

      const cases = screen.cases.map((row) => {
        const text = write("answer", row.text);
        return { ...row, text, why: write("reveal", row.why) };
      });

      return { ...screen, cases, groups, question, reveal: write("reveal", screen.reveal) };
    }
    case "try": {
      const question = write("question", screen.question);

      const options = screen.options.map((option) => ({
        ...option,
        text: write("answer", option.text),
      }));

      return { ...screen, options, question, reveal: write("reveal", screen.reveal) };
    }
    case "which": {
      const question = write("question", screen.question);

      const options = screen.options.map((option) => {
        const text = write("answer", option.text);
        return { ...option, alt: write("alt", option.alt), text };
      });

      return { ...screen, options, question, reveal: write("reveal", screen.reveal) };
    }
    default:
      return screen satisfies never;
  }
}

/** The draft with each of its words, in the order people read them, as `write` answers. */
function rewriteDraft(draft: LessonDraft, write: Write): LessonDraft {
  const some: Write = (kind, text) => (text.trim() === "" ? text : write(kind, text));
  const title = some("title", draft.title);

  const screens = draft.screens.map((screen) =>
    writeNamed(screen, { language: draft.language, write: some }),
  );

  return {
    ...draft,
    action: { ...draft.action, label: some("button", draft.action.label) },
    screens,
    title,
  };
}

export function listLines(draft: LessonDraft): LessonLine[] {
  const lines: LessonLine[] = [];

  rewriteDraft(draft, (kind, text) => {
    lines.push({ kind, text });
    return text;
  });

  return lines;
}

/** The same number, with the marks this language writes in it: “1,200” is “1.200” in Portuguese. */
function writeNumbers(screen: DraftScreen, { from, to }: { from: string; to: string }) {
  if (screen.type !== "bars") {
    return screen;
  }

  const bars = screen.bars.map((bar) => {
    const read = readBarValue({ language: from, value: bar.value });
    return read ? { ...bar, value: writeBarValue({ ...read, language: to }) } : bar;
  });

  return { ...screen, bars };
}

/**
 * The same lesson in another language, saying `texts`, one for each of its lines. Its pictures and
 * address stay.
 */
export function toTranslated(
  draft: LessonDraft,
  { language, texts }: { language: string; texts: readonly string[] },
): LessonDraft {
  const left = [...texts];
  const said = rewriteDraft(draft, (_kind, text) => left.shift() ?? text);

  const screens = said.screens.map((row) =>
    writeNumbers(row, { from: draft.language, to: language }),
  );

  return { ...said, language, screens };
}
