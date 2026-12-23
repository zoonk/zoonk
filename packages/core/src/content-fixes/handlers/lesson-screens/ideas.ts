import { isExampleQuote, isUnderlineQuote } from "@zoonk/ai/tasks/lesson-marks/mark-quotes";
import { z } from "zod";
import { type SavedLessonMapIdea, readSavedLessonMap } from "../../../library/lessons/lesson-map";
import {
  type SavedStepMarks,
  canShowIcon,
  readSavedStepMarks,
} from "../../../library/marks/step-marks";
import { safeParseStepContent } from "../../../library/steps/contract/step-contract";
import { toMarksNeedScreen } from "../../_utils/screen-marks";
import { type Screen, type ScreenList } from "./schema";
import { type ScreenLesson } from "./snapshot";

/** What the map says about an idea before the lesson, and its drawing, tell its old words. */
function reword(
  old: SavedLessonMapIdea | null | undefined,
  { about: line, ...words }: Pick<SavedLessonMapIdea, "label" | "text"> & { about?: string | null },
  byCompany: boolean,
): SavedLessonMapIdea {
  const said = { ...words, ...(line && { about: line }) };

  if (line === null && old) {
    const { about: _about, ...silent } = old;
    return reword(silent, words, byCompany);
  }

  if (!old || !byCompany || (old.label === said.label && old.text === said.text)) {
    return { ...old, ...said };
  }

  const { about: _about, iconId, ...rest } = old;
  return { ...rest, ...(old.label === said.label && { iconId }), ...said };
}

export function mapIdeas({
  byCompany,
  list,
  lesson,
  problems,
}: {
  byCompany: boolean;
  list: ScreenList;
  lesson: ScreenLesson;
  problems: string[];
}) {
  const map = readSavedLessonMap(lesson.before.summary);

  if (!list.ideas) {
    return { ideas: map?.ideas ?? [], summary: lesson.before.summary };
  }

  const used = new Set<number>();

  const ideas = list.ideas.flatMap((entry, index) => {
    const old = entry.from === undefined ? null : map?.ideas[entry.from];

    if (entry.from !== undefined && (!old || used.has(entry.from))) {
      problems.push(`ideas[${String(index)}].from: use a distinct existing idea index.`);
    }

    if (entry.from !== undefined) {
      used.add(entry.from);
    }

    if ("text" in entry) {
      const { from: _from, ...said } = entry;
      return [reword(old, said, byCompany)];
    }

    return old ? [old] : [];
  });

  const summary = { ...map, ideas };

  if (!readSavedLessonMap(summary)) {
    problems.push("ideas: supply a nonempty list of valid lesson-map ideas.");
  }

  return { ideas, summary: z.json().parse(summary) };
}

function fitEditedMarks(screen: Screen, marks: SavedStepMarks | null) {
  if (!marks) {
    return null;
  }

  const explanation =
    screen.kind === "explanation" && safeParseStepContent("explanation", screen.content);

  const example =
    screen.kind === "workedExample" && safeParseStepContent("workedExample", screen.content);

  const text =
    (explanation && explanation.success ? explanation.data.text : null) ??
    (example && example.success ? example.data.problem : null);

  const iconVisible =
    explanation &&
    explanation.success &&
    canShowIcon({ content: explanation.data, kind: "explanation" });

  return {
    ...marks,
    example:
      marks.example && text && isExampleQuote({ quote: marks.example, text })
        ? marks.example
        : null,
    underline:
      marks.underline && text && isUnderlineQuote({ quote: marks.underline, text })
        ? marks.underline
        : null,
    ...(!iconVisible && { iconId: null, iconNeed: null, iconPending: false }),
  };
}
/** The sentences the proposer picked, when the screen says them. */
function readHighlight({
  highlight,
  path,
  problems,
  screen,
}: {
  highlight: ScreenList["screens"][number]["highlight"];
  path: string;
  problems: string[];
  screen: Screen;
}) {
  const said = highlight && toMarksNeedScreen(screen)?.text;

  if (!highlight) {
    return {};
  }

  if (said === undefined) {
    problems.push(`${path}.highlight: only an explanation or a worked example has one.`);
    return {};
  }

  const { example, underline } = highlight;

  if (example && !isExampleQuote({ quote: example, text: said })) {
    problems.push(`${path}.highlight.example: copy one or more whole sentences of its text.`);
  }

  if (underline && !isUnderlineQuote({ quote: underline, text: said })) {
    problems.push(`${path}.highlight.underline: copy words of its text, without Markdown.`);
  }

  return highlight;
}

export function remapMarks({
  base,
  screen,
  contentChanged,
  entry,
  list,
  map,
  problems,
  path,
}: {
  base: Screen;
  screen: Screen;
  contentChanged: boolean;
  entry: ScreenList["screens"][number];
  list: ScreenList;
  map: ReturnType<typeof mapIdeas>;
  problems: string[];
  path: string;
}) {
  const marks = readSavedStepMarks(base.marks);
  const old = marks?.ideaIndex ?? null;

  const mapped =
    list.ideas && old !== null ? list.ideas.findIndex(({ from }) => from === old) : old;

  const keptIndex = mapped === -1 ? null : mapped;
  const index = entry.idea === undefined ? keptIndex : entry.idea;

  if (index !== null && !map.ideas[index]) {
    problems.push(`${path}.idea: choose an index in the final ideas list or null.`);
  }

  const highlight = readHighlight({ highlight: entry.highlight, path, problems, screen });

  if (!marks && index === null && Object.keys(highlight).length === 0) {
    return null;
  }

  const kept = contentChanged ? fitEditedMarks(screen, marks) : marks;

  return {
    example: null,
    iconId: null,
    iconPending: false,
    underline: null,
    ...kept,
    ...highlight,
    ...(entry.icon === null && { iconId: null, iconNeed: null, iconPending: false }),
    ideaIndex: index,
  };
}
