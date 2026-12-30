import { type LessonLine } from "@zoonk/ai/tasks/brands/translate-company-lesson";
import {
  type DraftScreen,
  type LessonDraft,
  type ScreenOf,
} from "../../lesson-drafts/draft-contract";

type Write = (kind: LessonLine["kind"], text: string) => string;

function writeWay(way: ScreenOf<"compare">["ours"], write: Write) {
  const name = write("name", way.name);
  return { goodFor: write("goodFor", way.goodFor), name, stopsAt: write("stopsAt", way.stopsAt) };
}

function writeScreen(screen: DraftScreen, write: Write): DraftScreen {
  switch (screen.type) {
    case "picture": {
      const text = write("line", screen.text);
      return { ...screen, alt: write("alt", screen.alt), text };
    }
    case "bars": {
      const text = write("line", screen.text);
      const bars = screen.bars.map((bar) => ({ ...bar, name: write("bar", bar.name) }));

      return {
        ...screen,
        bars,
        source: write("source", screen.source),
        text,
        unit: write("unit", screen.unit),
      };
    }
    case "compare": {
      const text = write("line", screen.text);
      const others = screen.others.map((way) => ({ ...way, ...writeWay(way, write) }));
      return { ...screen, others, ours: writeWay(screen.ours, write), text };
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
  const screens = draft.screens.map((screen) => writeScreen(screen, some));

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

/** The same lesson saying `texts`, one for each of its lines: its pictures and address stay. */
export function withLines(draft: LessonDraft, texts: readonly string[]): LessonDraft {
  const left = [...texts];
  return rewriteDraft(draft, (_kind, text) => left.shift() ?? text);
}
