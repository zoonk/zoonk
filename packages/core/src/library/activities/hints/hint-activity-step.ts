import "server-only";
import {
  type ActivityHintReference,
  type ActivityHintWork,
  activityHint,
} from "@zoonk/ai/tasks/hints/activity-hint";
import { hintLeaksSolution, solutionLines } from "@zoonk/ai/tasks/hints/hint-leaks";
import { prisma } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { type RefusedUsage } from "../../../entitlements/contract";
import { runMetered } from "../../../entitlements/run-metered";
import { getSession } from "../../../users/get-session";
import { libraryRowsVisibleTo } from "../../_utils/library-visibility";
import { parseStepContent } from "../../steps/contract/step-contract";
import { type ActivityStepContent } from "../activity-templates";
import { type ActivityHint, type ActivityHintInput } from "./activity-hint-contract";

const MAX_TAUGHT_CHARACTERS = 6000;

/** A real run is a few lines or rows; anything past this is no learner's work and never reaches a model. */
const MAX_WORK_CHARACTERS = 24_000;

type HintActivityStepResult =
  | { status: "unauthorized" }
  | { status: "notFound" }
  | { status: "invalid" }
  | { status: "alreadyAsked" }
  | { status: "unavailable" }
  | RefusedUsage
  | ({ status: "hinted" } & ActivityHint);

type HintableContent = Extract<ActivityStepContent, { template: "codeRunner" | "sqlPlayground" }>;

function isHintable(content: ActivityStepContent): content is HintableContent {
  return content.template === "codeRunner" || content.template === "sqlPlayground";
}

function cellText(cell: string | number | null): string {
  return cell === null ? "NULL" : String(cell);
}

function tablesText(content: Extract<HintableContent, { template: "sqlPlayground" }>): string {
  return content.fields.tables
    .map(
      (table) =>
        `${table.name}(${table.columns.map((column) => `${column.name} ${column.type}`).join(", ")})\n${table.rows
          .map((row) => row.map((cell) => cellText(cell)).join(" | "))
          .join("\n")}`,
    )
    .join("\n\n");
}

/** The learner's program: the starter with their text on the lines they may edit, and only those. */
function learnerCode({
  edits,
  fields,
}: {
  edits: { line: number; text: string }[];
  fields: Extract<HintableContent, { template: "codeRunner" }>["fields"];
}): string | null {
  const editable = new Set(fields.editableLines);

  if (edits.some((edit) => !editable.has(edit.line))) {
    return null;
  }

  const byLine = new Map(edits.map((edit) => [edit.line, edit.text]));

  return fields.starterCode
    .split("\n")
    .map((line, index) => byLine.get(index + 1) ?? line)
    .join("\n");
}

function hintInputs(
  content: HintableContent,
  work: ActivityHintInput["work"],
): { reference: ActivityHintReference; work: ActivityHintWork; solution: string[] } | null {
  if (content.template === "sqlPlayground") {
    if (work.kind !== "sql") {
      return null;
    }

    const { fields } = content;

    return {
      reference: {
        expected: {
          columns: fields.expected.columns,
          rows: fields.expected.rows.map((row) => row.map((cell) => cellText(cell))),
        },
        kind: "sql",
        solution: fields.solution,
        tables: tablesText(content),
      },
      solution: solutionLines({ solution: fields.solution }),
      work: {
        kind: "sql",
        query: work.query,
        run: work.run && {
          ...work.run,
          rows: work.run.rows.map((row) => row.map((cell) => cellText(cell))),
        },
      },
    };
  }

  if (work.kind !== "code") {
    return null;
  }

  const { fields } = content;
  const code = learnerCode({ edits: work.edits, fields });

  if (code === null) {
    return null;
  }

  return {
    reference: {
      editableLines: fields.editableLines,
      expectedOutput: fields.expectedOutput,
      input: fields.input ?? [],
      kind: "code",
      language: fields.language,
      solution: fields.solution,
      starterCode: fields.starterCode,
    },
    solution: solutionLines(fields),
    work: { code, input: work.input, kind: "code", run: work.run },
  };
}

function commonMistakes(content: HintableContent) {
  return content.template === "codeRunner"
    ? content.fields.mistakes.map((mistake) => ({
        feedback: mistake.feedback,
        sign: mistake.output,
      }))
    : content.fields.mistakes.map((mistake) => ({
        feedback: mistake.feedback,
        sign: mistake.mistake,
      }));
}

function teachingText(step: { content: unknown; kind: string }): string | null {
  if (step.kind === "explanation") {
    const content = parseStepContent("explanation", step.content);
    return [content.title, content.text].filter(Boolean).join(": ");
  }

  if (step.kind === "workedExample") {
    const content = parseStepContent("workedExample", step.content);
    return [content.problem, ...content.steps.map((item) => item.text), content.result].join(" ");
  }

  return null;
}

/** The lesson's teaching screens before this one, on its skill, so a hint uses only what was taught. */
async function findTaught({
  lessonId,
  position,
  skillId,
}: {
  lessonId: string;
  position: number;
  skillId: string | null;
}): Promise<string[]> {
  const steps = await prisma.step.findMany({
    orderBy: { position: "asc" },
    select: { content: true, kind: true },
    where: {
      kind: { in: ["explanation", "workedExample"] },
      lessonId,
      position: { lt: position },
      retiredAt: null,
      staged: false,
      ...(skillId ? { OR: [{ skillId }, { skillId: null }] } : {}),
    },
  });

  const texts = steps.flatMap((step) => teachingText(step) ?? []);
  const kept: string[] = [];
  let length = 0;

  for (const text of texts.toReversed()) {
    if (length + text.length > MAX_TAUGHT_CHARACTERS) {
      break;
    }

    kept.unshift(text);
    length += text.length;
  }

  return kept;
}

function validFocus({
  focus,
  reference,
}: {
  focus: ActivityHint["focus"];
  reference: ActivityHintReference;
}): ActivityHint["focus"] {
  if (!focus) {
    return null;
  }

  // A SQL screen shows no expected rows before Check, so a row has nowhere to point.
  if (reference.kind === "sql") {
    return null;
  }

  const limit = {
    input: reference.input.length,
    line: reference.starterCode.split("\n").length,
    outputRow: reference.expectedOutput.split("\n").length,
  }[focus.kind];

  return focus.index <= limit ? focus : null;
}

/**
 * A hint about the learner's own work on a code runner or SQL playground: private, made when they
 * tap, never stored. One request id makes at most one model call.
 */
export async function hintActivityStep({
  input,
  stepId,
}: {
  input: ActivityHintInput;
  stepId: string;
}): Promise<HintActivityStepResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (JSON.stringify(input.work).length + (input.previousHint?.length ?? 0) > MAX_WORK_CHARACTERS) {
    return { status: "invalid" };
  }

  const step = await prisma.step.findFirst({
    select: {
      content: true,
      lesson: { select: { language: true } },
      lessonId: true,
      position: true,
      skillId: true,
    },
    where: { id: stepId, kind: "activity", lesson: libraryRowsVisibleTo(userId), retiredAt: null },
  });

  if (!step) {
    return { status: "notFound" };
  }

  const content = parseStepContent("activity", step.content);

  if (!isHintable(content)) {
    return { status: "invalid" };
  }

  const inputs = hintInputs(content, input.work);

  if (!inputs) {
    return { status: "invalid" };
  }

  const taught = await findTaught({
    lessonId: step.lessonId,
    position: step.position,
    skillId: step.skillId,
  });

  const result = await runMetered({
    kind: "assist",
    // Scoped to hints, so a client-chosen id can never land on another feature's claim.
    requestId: getHashedUuid(`activity-hint:${stepId}:${input.requestId}`),
    run: () =>
      activityHint({
        analytics: { contentScope: "personal", distinctId: userId },
        commonMistakes: commonMistakes(content),
        explanation: content.check.kind === "interaction" ? content.check.explanation : "",
        language: step.lesson.language,
        previousHint: input.previousHint ?? null,
        prompt: content.prompt,
        reference: inputs.reference,
        taught,
        work: inputs.work,
      }),
  });

  if (result.status !== "ready") {
    return result;
  }

  const { data } = result.value;

  if (hintLeaksSolution({ hint: data.text, lines: inputs.solution })) {
    return { status: "unavailable" };
  }

  return {
    focus: validFocus({ focus: data.focus, reference: inputs.reference }),
    status: "hinted",
    text: data.text,
  };
}
