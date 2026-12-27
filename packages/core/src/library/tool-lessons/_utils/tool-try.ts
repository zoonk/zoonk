import "server-only";
import { type ToolLesson, type ToolTry } from "@zoonk/ai/tasks/tool-lesson/tool-lesson-schema";
import {
  type ActivityStepContent,
  type ActivityTemplate,
  getActivityTemplate,
} from "../../activities/activity-templates";
import { validateActivity } from "../../activities/validate-activity";
import { toAnswerOptions } from "../../drawings/drawn-questions";
import { practiceAnswerProblem } from "../../steps/_utils/practice-answer";
import { getProblemField } from "../lesson-tools";
import { runLessonQuery, tablesSchema } from "./shown-tool";

type Built = {
  content: ActivityStepContent | null;
  /** It can't be played like this. */
  broken: string[];
  /** It plays, and it would be better without it. */
  weak: string[];
};

/** A last line break is one more line for the learner to wonder about. */
function toProgram(code: unknown): unknown {
  return typeof code === "string" ? code.replace(/\n+$/u, "") : code;
}

function toCheck({ answers, ask, number, why }: ToolTry, template: ActivityTemplate) {
  if (answers) {
    return { kind: "choice", options: toAnswerOptions(answers), question: ask };
  }

  if (number) {
    return { ...number, explanation: why, kind: "numeric", question: ask };
  }

  const isGraded = template.checks.some((kind) => kind === "interaction");
  return { explanation: why, kind: isGraded ? "interaction" : "explore" };
}

/** A query's rows come from running it, on the tables every screen of the lesson has. */
async function completeQuery(
  fields: ToolTry["fields"],
  given: ToolLesson["tables"],
): Promise<{ fields: ToolTry["fields"]; problem: string | null }> {
  const tables = tablesSchema.safeParse(given);

  if (!tables.success || typeof fields.solution !== "string") {
    return { fields, problem: "needs a `solution` and the lesson's `tables`" };
  }

  const { expected, problem } = await runLessonQuery(fields.solution, tables.data);
  return { fields: { ...fields, expected, tables: tables.data }, problem };
}

function toFields({ fields, text }: ToolTry, template: ActivityTemplate): ToolTry["fields"] {
  const problemField = getProblemField(template);

  if (template.id === "codeRunner") {
    return {
      ...fields,
      solution: toProgram(fields.solution),
      starterCode: toProgram(fields.starterCode),
    };
  }

  return problemField ? { ...fields, [problemField]: text } : fields;
}

/** One try on the lesson's tool as the activity a learner plays. Its program, if any, hasn't run yet. */
export async function toToolTry({
  locale,
  one,
  tables,
  tool,
}: Pick<ToolLesson, "tables"> & { locale: string; one: ToolTry; tool: string }): Promise<Built> {
  const template = getActivityTemplate(tool);

  if (!template) {
    throw new Error(`There's no tool called ${tool}`);
  }

  const { fields, problem } =
    template.id === "sqlPlayground"
      ? await completeQuery(one.fields, tables)
      : { fields: toFields(one, template), problem: null };

  if (problem) {
    return { broken: [`fields.solution: ${problem}`], content: null, weak: [] };
  }

  const practice = {
    bridge: { text: one.text, title: one.title ?? one.ask },
    hints: one.hints.map((text) => ({ text })),
  };

  const checked = validateActivity({
    check: toCheck(one, template),
    ...(template.showsData(fields) && { data: { isExample: true } }),
    fields,
    practice,
    prompt: one.ask,
    template: template.id,
  });

  if (!checked.ok) {
    return {
      broken: checked.issues.map(({ message, path }) => (path ? `${path}: ${message}` : message)),
      content: null,
      weak: [],
    };
  }

  const { content } = checked;
  const given = practiceAnswerProblem({ content, locale });

  return { broken: [], content, weak: given ? [given] : [] };
}
