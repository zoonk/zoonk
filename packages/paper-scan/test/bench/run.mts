import { mkdirSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { renderRooms } from "./rooms.mts";
import { type CardScore, scoreLook, scoreStill } from "./score-cards.mts";
import { type SheetScore, scoreSheet } from "./score-sheets.mts";
import { renderSheets } from "./sheets.mts";

const HELP = `Renders classrooms or filled sheets with Blender, photographs them badly, and scores the reader.

  pnpm --filter @zoonk/paper-scan bench <what> [--count 20] [--first 1] [--out folder]

  stills   35 cards in one 1080p frame and one 12 MP photo of each room
  looks    five seconds of each room, 25 frames
  empty    rooms with look-alike posters and no cards
  sheets   filled answer sheets on a desk, by photo and by video frame

  --side <mm>      a card's side (190)
  --farther <n>    show each room n times farther away
  --skip-render    score the pictures already in the folder
`;

type Job = { farther: number; folder: string; seeds: number[]; what: string };

if (isMainThread) {
  await main();
} else {
  // eslint-disable-next-line typescript/no-unsafe-argument -- startWorker sends a Job.
  await work(workerData);
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      count: { default: "20", type: "string" },
      farther: { default: "1", type: "string" },
      first: { default: "1", type: "string" },
      out: { type: "string" },
      side: { default: "190", type: "string" },
      "skip-render": { default: false, type: "boolean" },
    },
  });

  const what = positionals[0] ?? "";

  if (!["empty", "looks", "sheets", "stills"].includes(what)) {
    process.stdout.write(HELP);

    return;
  }

  const folder = values.out ?? join(tmpdir(), "paper-scan-bench", what);
  const seeds = Array.from({ length: Number(values.count) }, (_, i) => Number(values.first) + i);
  mkdirSync(folder, { recursive: true });

  if (!values["skip-render"]) {
    await render({ cardSide: Number(values.side), folder, seeds, what });
  }

  const count = Math.min(6, Math.ceil(cpus().length / 2), seeds.length);

  const results = await Promise.all(
    Array.from({ length: count }, (_, worker) =>
      startWorker({
        farther: Number(values.farther),
        folder,
        seeds: seeds.filter((_seed, i) => i % count === worker),
        what,
      }),
    ),
  );

  process.stdout.write(
    what === "sheets" ? sheetReport(results.flat()) : cardReport(results.flat()),
  );
}

async function render({
  cardSide,
  folder,
  seeds,
  what,
}: {
  cardSide: number;
  folder: string;
  seeds: number[];
  what: string;
}) {
  if (what === "sheets") {
    await renderSheets({ out: folder, seeds });
  } else {
    await renderRooms({
      cardSide,
      frames: what === "looks" ? 25 : 1,
      out: folder,
      seeds,
      width: what === "looks" ? 2400 : 4000,
      withCards: what !== "empty",
    });
  }
}

type Result = { cards?: CardScore; shot: string; sheet?: SheetScore };

function startWorker(job: Job) {
  return new Promise<Result[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: job });
    worker.on("message", resolve);
    worker.on("error", reject);
  });
}

async function work({ farther, folder, seeds, what }: Job) {
  const results: Result[] = [];

  for (const seed of seeds) {
    for (const shot of what === "looks" ? (["video"] as const) : (["video", "photo"] as const)) {
      if (what === "sheets") {
        // eslint-disable-next-line no-await-in-loop -- One picture at a time keeps memory low.
        const sheet = await scoreSheet({ folder, seed, shot });
        results.push(...(sheet ? [{ sheet, shot }] : []));
      } else {
        // eslint-disable-next-line no-await-in-loop -- One picture at a time keeps memory low.
        const cards = await (what === "looks"
          ? scoreLook({ folder, seed })
          : scoreStill({ farther, folder, seed, shot }));

        results.push(...(cards ? [{ cards, shot }] : []));
      }
    }
  }

  // eslint-disable-next-line unicorn/require-post-message-target-origin -- A worker's port has no origin.
  parentPort!.postMessage(results);
}

function cardReport(results: Result[]) {
  return ["video", "photo"]
    .map((shot) => {
      const scores = results.flatMap((result) =>
        result.shot === shot && result.cards ? [result.cards] : [],
      );

      if (scores.length === 0) {
        return "";
      }

      const rows = new Map<string, { read: number; seen: number }>();

      for (const { byDistance } of scores) {
        for (const [distance, { read, seen }] of Object.entries(byDistance)) {
          for (const key of [distance, "all"]) {
            const row = rows.get(key) ?? { read: 0, seen: 0 };
            rows.set(key, { read: row.read + read, seen: row.seen + seen });
          }
        }
      }

      const wrong = scores.flatMap((score) => score.wrong);

      return [
        `${shot}: ${scores.length} rooms, ${wrong.length} wrong, ${median(scores.flatMap((score) => score.milliseconds)).toFixed(0)} ms a frame`,
        ...[...rows]
          .toSorted(([one], [other]) => order(one) - order(other))
          .map(
            ([name, row]) =>
              `  ${name.padEnd(5)} ${row.read} of ${row.seen}  ${percent(row.read / row.seen)}`,
          ),
        ...wrong.map((line) => `  WRONG ${line}`),
        "",
      ].join("\n");
    })
    .join("");
}

function isClean({ doubts, wrong }: { doubts: string[]; wrong: string[] }) {
  return doubts.length === 0 && wrong.length === 0;
}

function sheetReport(results: Result[]) {
  return ["video", "photo"]
    .map((shot) => {
      const scores = results.flatMap((result) =>
        result.shot === shot && result.sheet ? [result.sheet] : [],
      );

      const first = scores.flatMap((score) => score.first ?? []);
      const kept = scores.flatMap((score) => score.kept ?? []);

      const cleanFirst = first.filter((judged) => isClean(judged)).length;
      const cleanKept = kept.filter((judged) => isClean(judged)).length;
      const doubts = kept.flatMap((judged) => judged.doubts);
      // Any wrong answer from any picture counts, kept or not.
      const wrong = [...new Set([...first, ...kept].flatMap((judged) => judged.wrong))];

      return [
        `${shot}: ${scores.length} sheets, ${wrong.length} wrong`,
        `  first picture: ${first.length} found, ${cleanFirst} with nothing to ask (${percent(cleanFirst / scores.length)})`,
        `  up to three:   ${kept.length} found, ${cleanKept} with nothing to ask (${percent(cleanKept / scores.length)})`,
        `  ${kept.reduce((sum, judged) => sum + judged.marks, 0)} marks read, ${doubts.length} doubts, ${kept.reduce((sum, judged) => sum + judged.rightlyAsked, 0)} rightly asked`,
        `  ${median(scores.map((score) => score.milliseconds)).toFixed(0)} ms a sheet`,
        ...wrong.map((line) => `  WRONG ${line}`),
        ...doubts.map((line) => `  doubt ${line}`),
        "",
      ].join("\n");
    })
    .join("");
}

/** Rows are named for whole meters, and the total goes last. */
function order(name: string) {
  return name === "all" ? Infinity : Number(name.replace(" m", ""));
}

function median(values: number[]) {
  return values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0;
}

function percent(share: number) {
  return `${(share * 100).toFixed(1)}%`;
}
