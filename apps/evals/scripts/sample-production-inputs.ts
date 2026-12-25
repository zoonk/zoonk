import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs, promisify } from "node:util";
import { getLocalDatabaseUrl } from "@zoonk/db/local-database";
import z from "zod";
import { anonymize, getNamePatterns } from "./_utils/anonymize";

const DEFAULT_OUTPUT = "datasets/production-inputs.json";
const DEFAULT_LIMIT = 50;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const ID_LENGTH = 12;

/** Written by the product, never by a learner: a user called Luna must not blank a model's name. */
const LABEL_COLUMNS = new Set([
  "contextKind",
  "language",
  "model",
  "promptVersion",
  "questionModel",
  "questionPromptVersion",
  "recordedAnswers",
  "recordedCorrect",
  "recordedKind",
  "recordedRoute",
  "recordedScore",
  "requestedModel",
  "targetLanguage",
  "task",
]);

const JSON_COLUMNS = new Set(["input", "recordedAnswers", "recordedResult"]);

const runFile = promisify(execFile);

const rowsSchema = z.array(z.record(z.string(), z.string().nullable()));

type Row = z.infer<typeof rowsSchema>[number];

function parseCliArgs() {
  const { values } = parseArgs({
    options: {
      "database-url": { type: "string" },
      limit: { type: "string" },
      out: { type: "string" },
    },
  });

  const limit = Number(values.limit ?? DEFAULT_LIMIT);

  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error("--limit must be a positive integer.");
  }

  return {
    databaseUrl: requireLocalHost(values["database-url"] ?? getLocalDatabaseUrl()),
    limit,
    out: path.resolve(values.out ?? DEFAULT_OUTPUT),
  };
}

function requireLocalHost(value: string): string {
  const url = new URL(value);

  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing to sample from ${url.hostname}: only a local database is allowed.`);
  }

  return url.toString();
}

async function queryRows({ databaseUrl, sql }: { databaseUrl: string; sql: string }) {
  const { stdout } = await runFile("psql", [
    databaseUrl,
    "--no-psqlrc",
    "--tuples-only",
    "--no-align",
    "--command",
    `select coalesce(jsonb_agg(to_jsonb(sample) - 'label_rank'), '[]') from (${sql}) sample`,
  ]);

  return rowsSchema.parse(JSON.parse(stdout));
}

function toDatasetId(prefix: string, id: string | null): string {
  return `${prefix}-${createHash("sha256")
    .update(id ?? "")
    .digest("hex")
    .slice(0, ID_LENGTH)}`;
}

function anonymizeColumn({
  column,
  namePatterns,
  value,
}: {
  column: string;
  namePatterns: RegExp[];
  value: string;
}): unknown {
  const replaceNames = (text: string) =>
    LABEL_COLUMNS.has(column) ? text : anonymize({ namePatterns, text });

  if (!JSON_COLUMNS.has(column)) {
    return replaceNames(value);
  }

  return JSON.parse(value, (_key, field: unknown) =>
    typeof field === "string" ? replaceNames(field) : field,
  );
}

function anonymizeRow({
  namePatterns,
  prefix,
  row,
}: {
  namePatterns: RegExp[];
  prefix: string;
  row: Row;
}): Record<string, unknown> {
  const fields = Object.entries(row)
    .filter(([key]) => key !== "id")
    .map(([column, value]): [string, unknown] => [
      column,
      value === null ? null : anonymizeColumn({ column, namePatterns, value }),
    ]);

  return { id: toDatasetId(prefix, row.id ?? null), ...Object.fromEntries(fields) };
}

const SECTIONS = [
  {
    name: "goals",
    prefix: "goal",
    sql: `
      select id, language, prompt, kind::text as "recordedKind", target_language as "targetLanguage"
      from goals
    `,
    strata: `"recordedKind", language`,
    table: "goals",
  },
  {
    name: "goalUnderstandings",
    prefix: "understanding",
    sql: `
      select id, language, normalized_prompt as prompt, result->>'route' as "recordedRoute",
        result::text as "recordedResult", model, prompt_version as "promptVersion"
      from goal_understandings
    `,
    strata: `"recordedRoute", language`,
    table: "goal_understandings",
  },
  {
    name: "tutorQuestions",
    prefix: "question",
    sql: `
      select question.id, library.language,
        question.context_kind::text as "contextKind", question.question, question.answer,
        to_jsonb(question)->>'model' as model,
        to_jsonb(question)->>'prompt_version' as "promptVersion"
      from lesson_questions question
      join lesson_question_threads thread on thread.id = question.thread_id
      left join library_lessons library on library.id = thread.library_lesson_id
    `,
    strata: `"contextKind", language`,
    table: "lesson_questions",
  },
  {
    name: "typedAnswers",
    prefix: "answer",
    sql: `
      select attempt.id, coalesce(lesson.language, item.language) as language,
        coalesce(step.content, item.content)->>'question' as question,
        attempt.answer->>'text' as answer, attempt.is_correct::text as "recordedCorrect",
        attempt.score::text as "recordedScore",
        coalesce(step.model, item.model) as "questionModel",
        coalesce(step.prompt_version, item.prompt_version) as "questionPromptVersion"
      from attempts attempt
      left join library_steps step on step.id = attempt.step_id
      left join library_lessons lesson on lesson.id = step.lesson_id
      left join items item on item.id = attempt.item_id
      where attempt.answer->>'kind' = 'typedAnswer'
    `,
    strata: `"recordedCorrect", language`,
    table: "attempts",
  },
  {
    name: "evaluationRuns",
    prefix: "evaluation",
    sql: `
      select id, task, model, requested_model as "requestedModel",
        prompt_version as "promptVersion", input::text as input,
        answers::text as "recordedAnswers"
      from evaluation_runs
      where input is not null
    `,
    strata: "task",
    table: "evaluation_runs",
  },
] as const;

type Section = (typeof SECTIONS)[number];

function stratifiedSql({ limit, section }: { limit: number; section: Section }) {
  return `
    select * from (
      select ranked.*, row_number() over (partition by ${section.strata} order by random()) as label_rank
      from (${section.sql}) ranked
    ) sampled
    order by label_rank
    limit ${limit}
  `;
}

async function tableExists({ databaseUrl, table }: { databaseUrl: string; table: string }) {
  const rows = await queryRows({
    databaseUrl,
    sql: `select (to_regclass('public.${table}') is not null)::text as present`,
  });

  return rows[0]?.present === "true";
}

async function sampleSection({
  databaseUrl,
  limit,
  namePatterns,
  section,
}: {
  databaseUrl: string;
  limit: number;
  namePatterns: RegExp[];
  section: Section;
}): Promise<Record<string, unknown>[] | null> {
  if (!(await tableExists({ databaseUrl, table: section.table }))) {
    return null;
  }

  const rows = await queryRows({ databaseUrl, sql: stratifiedSql({ limit, section }) });

  return rows.map((row) => anonymizeRow({ namePatterns, prefix: section.prefix, row }));
}

async function main() {
  const { databaseUrl, limit, out } = parseCliArgs();
  const users = await queryRows({ databaseUrl, sql: "select name, username from users" });

  const namePatterns = getNamePatterns({
    names: users.flatMap((user) => user.name ?? []),
    usernames: users.flatMap((user) => user.username ?? []),
  });

  const sampled = await Promise.all(
    SECTIONS.map(async (section) => ({
      name: section.name,
      rows: await sampleSection({ databaseUrl, limit, namePatterns, section }),
    })),
  );

  const dataset = {
    note: "Anonymized sample. Recorded labels are what production decided, with the model and prompt version that decided them, not ground truth.",
    sampledAt: new Date().toISOString(),
    source: `local database ${new URL(databaseUrl).pathname.slice(1)}`,
    ...Object.fromEntries(sampled.map((section) => [section.name, section.rows ?? []])),
  };

  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, `${JSON.stringify(dataset, null, 2)}\n`);

  const summary = sampled
    .map((section) => `${section.name} ${section.rows?.length ?? "skipped (no table)"}`)
    .join(", ");

  process.stdout.write(`Saved to ${out}: ${summary}.\n`);
}

await main();
