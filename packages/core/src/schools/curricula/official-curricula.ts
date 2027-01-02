import "server-only";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { type ReadableStream as WebStream } from "node:stream/web";
import { z } from "zod";
import { curriculumFrameworkSchema, curriculumItemSchema } from "./curriculum";
import { type LoadedCurriculum, loadCurriculum } from "./load-curriculum";
import { readLearningCommons } from "./sources/learning-commons";
import { readSaeb } from "./sources/saeb";
import { addTopicNames, topicNamesSchema } from "./sources/topic-names";

export const CURRICULUM_SOURCES = ["bncc", "saeb", "learning-commons"] as const;
export type CurriculumSource = (typeof CURRICULUM_SOURCES)[number];

/** The publisher's release, as its download page names it: https://docs.learningcommons.org/knowledge-graph/using-knowledge-graph/local-files */
export const releaseSchema = z.string().regex(/^v\d+\.\d+\.\d+$/u);

const curriculaSchema = z.array(
  z.object({ framework: curriculumFrameworkSchema, items: z.array(curriculumItemSchema) }),
);

type OpenLines = Parameters<typeof readLearningCommons>[0]["openLines"];

function toLines(input: Readable): AsyncIterable<string> {
  return createInterface({ crlfDelay: Number.POSITIVE_INFINITY, input });
}

/** The file is about a gigabyte, so its lines go straight from the network to the reader. */
function downloadRelease(release: string): OpenLines {
  return async function* openLines(file) {
    const response = await fetch(
      `https://cdn.learningcommons.org/knowledge-graph/${release}/exports/${file}.jsonl`,
    );

    if (!response.ok || !response.body) {
      throw new Error(`Learning Commons has no ${file} for ${release}: ${response.status}`);
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same stream, typed by the DOM.
    yield* toLines(Readable.fromWeb(response.body as WebStream));
  };
}

async function* readSource({
  openLines,
  source,
}: {
  openLines: OpenLines | null;
  source: CurriculumSource;
}) {
  if (source === "bncc") {
    const { default: curricula } = await import("./generated/bncc.json");
    yield* curriculaSchema.parse(curricula);
  } else if (source === "saeb") {
    yield readSaeb();
  } else if (openLines) {
    const { default: file } = await import("./sources/us-topic-names.json");
    const names = topicNamesSchema.parse(file);

    for await (const curriculum of readLearningCommons({ openLines })) {
      yield addTopicNames(curriculum, names);
    }
  }
}

/** Loads every framework of one publisher, one at a time. Running it again finishes what a last run left. */
export async function loadOfficialCurricula({
  openLines,
  release,
  source,
}: {
  /** Reads a copy already on disk instead of the publisher's own address. */
  openLines?: OpenLines;
  release: string | null;
  source: CurriculumSource;
}): Promise<LoadedCurriculum[]> {
  const lines = openLines ?? (release === null ? null : downloadRelease(release));
  const loaded: LoadedCurriculum[] = [];

  for await (const curriculum of readSource({ openLines: lines, source })) {
    loaded.push(await loadCurriculum(curriculum));
  }

  return loaded;
}
