import {
  type ShelfText,
  type WritingTaskContext,
} from "@zoonk/ai/tasks/schools/format-writing-task";
import {
  type TextToReadFirst,
  type WrittenTask,
} from "@zoonk/ai/tasks/schools/writing-task-schema";
import { type Finding, type SchoolUnitInput } from "./school-unit-contract";

/** One of our library's texts, with where it was read when somebody else wrote it. */
export type Shelved = ShelfText & { id: string; source: string | null };

/** Everything something to write is written from. */
export type WritingTaskInput = Pick<WritingTaskContext, "readFor" | "under"> & {
  shelf: Shelved[];
  unit: SchoolUnitInput;
};

export type DraftedTask = { models: string[]; written: WrittenTask };
export type TaskFinding = Finding<"request" | "texts">;

/** One text a class reads first, as it was when it was written or picked. */
type FinishedText = {
  author: string | null;
  source: string | null;
  text: string;
  /** Our library's own, whose words nobody changes. Null for one written with this. */
  textId: string | null;
  title: string;
};

/** One version of something to give a class to write, as every school gets it. */
export type WritingTask = {
  /** What its readers still found; on a stopped one, why no teacher sees it. */
  findings: TaskFinding[];
  /** Times it was fixed after its readers. */
  fixes: number;
  kind: WrittenTask["kind"];
  language: string;
  models: string[];
  request: string;
  stage: SchoolUnitInput["stage"];
  status: "ready" | "stopped";
  texts: FinishedText[];
  title: string;
};

function finishText(text: TextToReadFirst, shelf: readonly Shelved[]): FinishedText[] {
  if (text.from === "ours") {
    return [{ author: null, source: null, text: text.text, textId: null, title: text.title }];
  }

  const found = shelf[text.number - 1];

  return found
    ? [
        {
          author: found.author,
          source: found.source,
          text: found.text,
          textId: found.id,
          title: found.title,
        },
      ]
    : [];
}

/** What schools get, with the shelf's own words and authors in their places. */
export function finishTask({
  draft: { models, written },
  findings,
  fixes,
  input: { shelf, unit },
}: {
  draft: DraftedTask;
  findings: TaskFinding[];
  fixes: number;
  input: Pick<WritingTaskInput, "shelf"> & { unit: Pick<SchoolUnitInput, "language" | "stage"> };
}): WritingTask {
  const { kind, request, texts, title } = written;

  return {
    findings,
    fixes,
    kind,
    language: unit.language,
    models,
    request,
    stage: unit.stage,
    status: findings.some(({ stops }) => stops) ? "stopped" : "ready",
    texts: texts.flatMap((text) => finishText(text, shelf)),
    title,
  };
}
