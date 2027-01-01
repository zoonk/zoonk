/* oxlint-disable no-console -- This tool reports what each re-read would save. */
import { spawnSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { type get as getBlob } from "@vercel/blob";
import { type toBlueprintContent } from "@zoonk/core/library/exams/blueprint-content";
import { readBlueprintContent } from "@zoonk/core/library/exams/save-exam-blueprint";
import {
  type Exam,
  type ExamBlueprint,
  type Source,
  db,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { expect, test, vi } from "vitest";
import { start } from "workflow/api";
import { z } from "zod";
import { readNoticeAgainWorkflow } from "../../src/workflows/freshness/read-notice-again-workflow";
import { compareGraphs, copyGraphs, readProductionGraphs } from "./graph-copy";
import { compareReading } from "./reading-changes";

type BlueprintWords = typeof tables.examBlueprintWords.$inferSelect;

const spend = vi.hoisted(() => ({ usd: 0 }));

vi.mock("@zoonk/ai/provenance/ai-generation-sink", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  captureAiGeneration: async ({ provenance }: { provenance: { costUsd?: number } }) => {
    spend.usd += provenance.costUsd ?? 0;
  },
}));

const dropped = vi.hoisted(() => [] as string[]);

/** What the fact check refused of each reading, which a lost fact usually traces to. */
vi.mock("@zoonk/core/library/exams/blueprint-content", async (importOriginal) => {
  const content = await importOriginal<{ toBlueprintContent: typeof toBlueprintContent }>();

  return {
    ...content,
    toBlueprintContent: (input: Parameters<typeof toBlueprintContent>[0]) => {
      const kept = new Set(input.supportedIds);

      // A corrected reading checks its claims again, and only its last check is what's saved.
      dropped.length = 0;

      dropped.push(
        ...input.facts.flatMap(({ found, id, settled, statement }) =>
          found && (settled || kept.has(id)) ? [] : [`  dropped ${id}: ${statement}`],
        ),
      );

      return content.toBlueprintContent(input);
    },
  };
});

const written = vi.hoisted(() => new Map<string, { bytes: Buffer; contentType: string }>());

/**
 * The API's environment can name a shared Blob store, and a re-read copies public files there under
 * production's source ids, so writes stay in this process, where later steps read them back, as a
 * scanned PDF's pages are. Reads of production's stored copies still reach the store.
 */
vi.mock("@vercel/blob", async (importOriginal) => {
  const blob = await importOriginal<{ get: typeof getBlob }>();
  const { Readable } = await import("node:stream");

  return {
    ...blob,
    del: async () => null,
    get: async (...input: Parameters<typeof getBlob>) => {
      const [urlOrPathname] = input;
      const file = written.get(urlOrPathname);

      return file
        ? {
            blob: { contentType: file.contentType, size: file.bytes.length, url: urlOrPathname },
            headers: new Headers(),
            statusCode: 200,
            stream: Readable.toWeb(Readable.from([file.bytes])),
          }
        : blob.get(...input);
    },
    put: async (pathname: string, bytes: Buffer, options?: { contentType?: string }) => {
      const url = `https://exam-reread.invalid/${pathname}`;
      const contentType = options?.contentType ?? "";
      written.set(url, { bytes, contentType });
      written.set(pathname, { bytes, contentType });

      return {
        contentDisposition: "inline",
        contentType,
        downloadUrl: url,
        etag: "",
        pathname,
        url,
      };
    },
    setTtl: async () => null,
  };
});

const REPO_ROOT = new URL("../../../../", import.meta.url).pathname;
const STAFF_OUTPUT_MIB = 256;
const STAFF_OUTPUT_BYTES = STAFF_OUTPUT_MIB * 1024 * 1024;
const RUN_TIMEOUT_MS = 60 * 60 * 1000;
const WORDS_ROWS = 100;
const examBlueprintId = process.env.EXAM_REREAD_ID ?? "";
const runs = Number(process.env.EXAM_REREAD_RUNS ?? "1");
const out = process.env.EXAM_REREAD_OUT;

/** Reads production through this machine's staff login, as `pnpm zoonk staff …` does. */
function staff<Result>({ args, schema }: { args: string[]; schema: z.ZodType<Result> }): Result {
  const { status, stdout } = spawnSync(process.execPath, ["apps/cli/src/main.ts", ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: STAFF_OUTPUT_BYTES,
    stdio: ["ignore", "pipe", "inherit"],
  });

  if (status !== 0) {
    throw new Error(`The staff CLI failed (exit ${status}). Run \`pnpm zoonk whoami\`.`);
  }

  return schema.parse(JSON.parse(stdout));
}

function readProduction() {
  const { record: blueprint } = staff({
    args: ["staff", "get", "ExamBlueprint", examBlueprintId],
    schema: z.object({ record: z.custom<ExamBlueprint | null>() }),
  });

  if (blueprint?.visibility !== "public" || blueprint.ownerId) {
    throw new Error("Only a shared exam's notice is read again.");
  }

  const { record: exam } = staff({
    args: ["staff", "get", "Exam", blueprint.examId],
    schema: z.object({ record: z.custom<Exam>() }),
  });

  const content = readBlueprintContent(blueprint);

  const ids = [...new Set([blueprint.sourceId, ...(content.edition.sourceIds ?? [])])].filter(
    (id): id is string => Boolean(id),
  );

  const sources = ids.map(
    (id) =>
      staff({
        args: ["staff", "get", "Source", id],
        schema: z.object({ record: z.custom<Source>() }),
      }).record,
  );

  if (sources.some((source) => source.visibility !== "public")) {
    throw new Error("The exam's notice cites a private source.");
  }

  const { records: words } = staff({
    args: [
      "staff",
      "list",
      "ExamBlueprintWords",
      "--where",
      `examBlueprintId eq ${examBlueprintId}`,
      "--limit",
      String(WORDS_ROWS),
    ],
    schema: z.object({ records: z.array(z.custom<BlueprintWords>()) }),
  });

  return {
    blueprint,
    content,
    exam,
    graphs: readProductionGraphs({ examBlueprintId, staff }),
    sources,
    words,
  };
}

type Production = ReturnType<typeof readProduction>;

/** A re-read can refresh its sources, so each one starts from production's copies too. */
async function copySources(production: Production) {
  await db
    .delete(tables.examBlueprints)
    .where(eq(tables.examBlueprints.id, production.blueprint.id));

  await db
    .delete(tables.sources)
    .where(matching.sources({ id: { in: production.sources.map(({ id }) => id) } }));

  if (production.sources.length === 0) {
    return;
  }

  await db
    .insert(tables.sources)
    .values(
      // The database computes whether a source has readable text.
      production.sources.map(({ hasReadableText: _computed, ...source }) => ({
        ...source,
        replacedById: null,
        reusePolicy: source.reusePolicy ?? undefined,
        structure: source.structure ?? undefined,
      })),
    )
    .onConflictDoNothing();
}

/** Each re-read starts from what production stores, as one there would. */
async function resetBlueprint(production: Production) {
  const { blueprint, exam, words } = production;
  await copySources(production);

  await db
    .insert(tables.exams)
    .values({ ...exam, mergedIntoId: null })
    .onConflictDoNothing();

  await db
    .insert(tables.examBlueprints)
    .values({
      ...blueprint,
      edition: blueprint.edition ?? undefined,
      structure: blueprint.structure ?? {},
      topicFrequency: blueprint.topicFrequency ?? undefined,
    });

  if (words.length > 0) {
    await db
      .insert(tables.examBlueprintWords)
      .values(words.map((row) => ({ ...row, words: row.words ?? {} })));
  }

  await copyGraphs(production.graphs);
}

async function readAgain(production: Production) {
  await resetBlueprint(production);
  dropped.length = 0;
  const before = spend.usd;
  const run = await start(readNoticeAgainWorkflow, [{ examBlueprintId }]);
  const { status } = await run.returnValue;

  const saved = foundRow(
    await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId } }),
  );

  const content = readBlueprintContent(saved);

  return {
    content,
    costUsd: spend.usd - before,
    dropped: [...dropped],
    graph: await compareGraphs({ examBlueprintId, graphs: production.graphs.graphs }),
    status,
    ...compareReading({ saved: content, stored: production.content }),
  };
}

function describeResult({
  index,
  result,
}: {
  index: number;
  result: Awaited<ReturnType<typeof readAgain>>;
}): string {
  return [
    `Re-read ${index + 1}: $${result.costUsd.toFixed(2)}, ${result.status}`,
    ...result.changed.map((line) => `  changed ${line}`),
    ...result.gained.map((line) => `  gained ${line}`),
    ...result.graph,
    ...result.dropped,
  ].join("\n");
}

test(
  "reads the exam's notice again with this checkout and lists what it would change",
  async () => {
    const production = readProduction();
    console.log(`Reading ${production.exam.name} again ${runs} times.`);

    const results: Awaited<ReturnType<typeof readAgain>>[] = [];

    for (let index = 0; index < runs; index += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Each re-read starts from production's copy, so they can't share it.
      const result = await readAgain(production);
      results.push(result);
      console.log(describeResult({ index, result }));
    }

    if (out) {
      await writeFile(
        out,
        JSON.stringify(
          results.map(({ content }) => content),
          null,
          2,
        ),
      );
    }

    const unchanged = results.filter(({ changed }) => changed.length === 0).length;

    console.log(
      `${unchanged} of ${runs} re-reads changed no stored fact. Spent $${spend.usd.toFixed(2)}.`,
    );

    expect(results.map(({ status }) => status)).toStrictEqual(results.map(() => "read"));
  },
  RUN_TIMEOUT_MS * runs,
);
