/* oxlint-disable no-console -- This tool reports what it wrote and what it cost. */
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type AiGeneration } from "@zoonk/ai/provenance/ai-generation-sink";
import { type checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { type readAsStudent } from "@zoonk/ai/tasks/schools/read-as-student";
import { type reviewSchoolClass } from "@zoonk/ai/tasks/schools/review-school-class";
import { type planUnit } from "@zoonk/core/library/official-units/plan-unit";
import { type SchoolUnitInput } from "@zoonk/core/library/official-units/school-unit-contract";
import { prisma } from "@zoonk/db";
import { expect, test, vi } from "vitest";
import { start } from "workflow/api";
import { z } from "zod";
import { writeContentWorkflow } from "../../src/workflows/schools/write-content-workflow";
import { type ItemInput, readWritten, setUpItems } from "./item-rows";
import { saveAnswers } from "./saved-answers";

const out = process.env.SCHOOL_UNIT_OUT ?? "";
const MINUTE_MS = 60_000;
const RUN_MINUTES = 180;
const RUN_TIMEOUT_MS = RUN_MINUTES * MINUTE_MS;

const spend = vi.hoisted(() => ({ usd: 0 }));

/** Each call is kept as it ends, since a run that fails has still paid for them. */
vi.mock("@zoonk/ai/provenance/ai-generation-sink", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  captureAiGeneration: async (generation: AiGeneration) => {
    spend.usd += generation.provenance.costUsd ?? 0;

    appendFileSync(
      join(process.env.SCHOOL_UNIT_OUT ?? "", "calls.jsonl"),
      `${JSON.stringify({ at: new Date().toISOString(), ...generation })}\n`,
    );
  },
}));

/** What each reader said, since a lesson or a class that gets fixed keeps only the last word. */
const keepReading = vi.hoisted(
  () =>
    <Input extends object, Output extends { data: unknown }>(
      name: string,
      read: (input: Input) => Promise<Output>,
    ) =>
    async (input: Input) => {
      const result = await read(input);
      const { appendFileSync: append } = await import("node:fs");

      append(
        `${process.env.SCHOOL_UNIT_OUT}/readings.jsonl`,
        `${JSON.stringify({ data: result.data, name, of: "lesson" in input ? input.lesson : null })}\n`,
      );

      return result;
    },
);

vi.mock("@zoonk/ai/tasks/quality/lesson-quality-check", async (importOriginal) => {
  const original = await importOriginal<{ checkLessonQuality: typeof checkLessonQuality }>();
  return { checkLessonQuality: keepReading("lesson", original.checkLessonQuality) };
});

vi.mock("@zoonk/ai/tasks/schools/read-as-student", async (importOriginal) => {
  const original = await importOriginal<{ readAsStudent: typeof readAsStudent }>();
  return { readAsStudent: keepReading("student", original.readAsStudent) };
});

vi.mock("@zoonk/ai/tasks/schools/review-school-class", async (importOriginal) => {
  const original = await importOriginal<{ reviewSchoolClass: typeof reviewSchoolClass }>();
  return { reviewSchoolClass: keepReading("teacher", original.reviewSchoolClass) };
});

type SavedRun = Pick<Awaited<ReturnType<typeof readWritten>>, "plans" | "unit">;

/** What an earlier run already paid for: its plan of the unit, and its class with what its readers said. */
const kept = vi.hoisted(() => {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- The mocks only see what's hoisted.
  async function readKept() {
    const { readFileSync: readFile } = await import("node:fs");
    const from = process.env.SCHOOL_UNIT_FROM;

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- This tool wrote the file.
    return from ? (JSON.parse(readFile(`${from}/unit.json`, "utf8")) as SavedRun) : null;
  }

  return readKept;
});

/** One lesson of the unit, with only the parts it owes; the class still answers for all of them. */
const keepOneLesson = vi.hoisted(() => (unit: SavedRun["unit"]): SavedRun["unit"] => {
  const number = Number(process.env.SCHOOL_UNIT_LESSON);
  const lesson = unit.lessons[number - 1];

  return lesson
    ? {
        ...unit,
        items: unit.items.map((item) => ({
          ...item,
          parts: item.parts.map((part) => ({ ...part, lesson: part.lesson === number ? 1 : null })),
        })),
        lessons: [lesson],
      }
    : unit;
});

vi.mock("@zoonk/core/library/official-units/plan-unit", async (importOriginal) => {
  const original = await importOriginal<{ planUnit: typeof planUnit }>();

  return {
    planUnit: async (input: SchoolUnitInput) => {
      const saved = await kept();
      return keepOneLesson(saved?.unit ?? (await original.planUnit(input)));
    },
  };
});

vi.mock("@zoonk/core/library/official-units/write-class", async (importOriginal) => {
  const original = await importOriginal<object>();
  const saved = await kept();
  const [plan] = saved?.plans ?? [];

  return plan
    ? {
        writePlan: async () => ({
          atHome: plan.atHome ?? { ask: "", do: "" },
          model: plan.models[0],
          plan: plan.plan,
        }),
        writeQuestions: async () => ({
          model: plan.models[0],
          questions: { check: plan.check, worksheet: plan.worksheet },
        }),
      }
    : original;
});

vi.mock("@zoonk/core/library/official-units/judge-class", async (importOriginal) => {
  const original = await importOriginal<object>();
  const saved = await kept();
  const [plan] = saved?.plans ?? [];

  return plan
    ? {
        checkClass: () => [],
        readClassAsStudent: async () => [],
        readClassAsTeacher: async () => ({ findings: [], proofs: plan.proofs }),
        solveCheck: async () => [],
      }
    : original;
});

/** Pictures and copies of public documents stay in the folder, where later steps read them back. */
vi.mock("@vercel/blob", async (importOriginal) => {
  const folder = join(process.env.SCHOOL_UNIT_OUT ?? "", "files");
  const { mkdir, readFile, writeFile: write } = await import("node:fs/promises");
  const { Readable } = await import("node:stream");
  const written = new Map<string, { contentType: string; path: string }>();

  return {
    ...(await importOriginal<object>()),
    del: async () => null,
    get: async (urlOrPathname: string) => {
      const file = written.get(urlOrPathname);

      if (!file) {
        return null;
      }

      const bytes = await readFile(file.path);

      return {
        blob: { contentType: file.contentType, size: bytes.length, url: urlOrPathname },
        headers: new Headers(),
        statusCode: 200,
        stream: Readable.toWeb(Readable.from([bytes])),
      };
    },
    put: async (name: string, bytes: Buffer, options?: { contentType?: string }) => {
      const pathname = `${written.size}-${name.replaceAll("/", "-")}`;
      const url = `https://school-unit.invalid/${pathname}`;
      const file = { contentType: options?.contentType ?? "", path: join(folder, pathname) };

      await mkdir(folder, { recursive: true });
      await write(file.path, bytes);
      written.set(url, file);
      written.set(pathname, file);

      return {
        contentDisposition: "inline",
        contentType: file.contentType,
        downloadUrl: url,
        etag: "",
        pathname,
        url,
      };
    },
    setTtl: async () => null,
  };
});

saveAnswers({ byHand: process.env.SCHOOL_UNIT_BY_HAND || null, folder: join(out, "answers") });

const FILES_HOST = "school-unit.invalid";
const fetchForReal = globalThis.fetch;

/** The picture check opens a picture by its address, which only this folder has. */
vi.stubGlobal("fetch", async (...input: Parameters<typeof fetch>) => {
  const [request] = input;
  const url = new URL(request instanceof Request ? request.url : request);

  return url.hostname === FILES_HOST
    ? new Response(readFileSync(join(out, "files", url.pathname.slice(1))), {
        headers: { "content-type": url.pathname.endsWith(".webp") ? "image/webp" : "" },
      })
    : fetchForReal(...input);
});

/** What a lesson is read from, parents first, so the rows can be copied to a database to play it. */
const CONTENT_TABLES = [
  "media_assets",
  "lesson_icons",
  "sources",
  "skills",
  "courses",
  "course_categories",
  "library_chapters",
  "course_chapters",
  "library_lessons",
  "chapter_lessons",
  "lesson_skills",
  "library_lesson_sources",
  "items",
  "library_steps",
  "library_step_option_pictures",
  "library_step_sources",
];

async function readContentRows() {
  const tables = await Promise.all(
    CONTENT_TABLES.map(async (table) => {
      const rows = await prisma.$queryRawUnsafe<{ row: unknown }[]>(
        // An alias named after a column, such as `content`, would read that column alone.
        `SELECT to_jsonb(whole_row) AS row FROM ${table} AS whole_row`,
      );

      return { rows: rows.map(({ row }) => row), table };
    }),
  );

  return tables;
}

function save(name: string, value: unknown): Promise<void> {
  return writeFile(join(out, name), JSON.stringify(value, null, 2));
}

test(
  "writes the unit with this checkout and keeps everything it wrote",
  async () => {
    mkdirSync(dirname(join(out, "files", "any")), { recursive: true });

    const input = z
      .custom<ItemInput>()
      .parse(JSON.parse(readFileSync(process.env.SCHOOL_UNIT_INPUT ?? "", "utf8")));

    const startedAt = Date.now();
    const keys = await setUpItems(input);
    const runs = await Promise.all(keys.map((key) => start(writeContentWorkflow, [key])));

    try {
      await Promise.all(runs.map((run) => run.returnValue));
      const written = await readWritten(keys);
      await save("unit.json", { input, minutes: (Date.now() - startedAt) / MINUTE_MS, ...written });

      console.log(
        [
          ...written.lessons.map(({ status, title }) => `lesson ${status}: ${title}`),
          ...written.plans.map(
            ({ codes, fixes, status }) => `plan ${codes.join(", ")} ${status}, ${fixes} fixes`,
          ),
          `missing: ${written.missing.join(", ") || "none"}`,
        ].join("\n"),
      );
    } finally {
      await save("rows.json", await readContentRows());
      console.log(`Spent $${spend.usd.toFixed(2)}.`);
    }

    const states = await Promise.all(runs.map((run) => run.status));

    expect(states.every((state) => state === "completed")).toBe(true);
  },
  RUN_TIMEOUT_MS,
);
