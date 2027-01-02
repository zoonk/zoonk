import "server-only";
import { count, eq, tables } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { readSharedLibrary } from "../schools/access/shared-library";
import { CURRICULUM_SOURCES, loadOfficialCurricula } from "../schools/curricula/official-curricula";
import { loadReadingTexts } from "../schools/reading/load-reading-texts";
import { getRepairActor } from "./_utils/repair-actor";

/** What the shared library is filled from: official curricula, and our own texts to read aloud. */
export const LIBRARY_SOURCES = [...CURRICULUM_SOURCES, "reading-texts"] as const;

export type CurriculaRequest = { release: string | null; source: (typeof LIBRARY_SOURCES)[number] };

type LoadedFramework = { items: number; name: string; place: string | null; version: string };

type CurriculaLoad =
  | { loaded: LoadedFramework[]; status: "preview" }
  | { status: "forbidden" | "missingScope" | "start" | "unauthorized" };

function listLoaded(): Promise<LoadedFramework[]> {
  return readSharedLibrary(async (db) => {
    const { curriculumFrameworks: framework, curriculumItems: item } = tables;

    return db
      .select({
        items: count(item.id),
        name: framework.name,
        place: framework.place,
        version: framework.version,
      })
      .from(framework)
      .leftJoin(item, eq(item.frameworkId, framework.id))
      .groupBy(framework.id)
      .orderBy(framework.place, framework.name);
  });
}

/** What's loaded now, or whether this login may load a publisher's curricula for every school. */
export async function requestCurriculaLoad({
  apply,
  ...target
}: CurriculaRequest & { apply: boolean }): Promise<CurriculaLoad> {
  const { actor, audit } = await getRepairActor({ apply, event: "staff.load-curricula", target });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  audit({ status: apply ? "start" : "preview" });
  return apply ? { status: "start" } : { loaded: await listLoaded(), status: "preview" };
}

/** The load itself, for the workflow's one step. It ends with one line that says what changed. */
export async function runCurriculaLoad({ release, source }: CurriculaRequest): Promise<void> {
  if (source === "reading-texts") {
    logInfo(JSON.stringify({ ...(await loadReadingTexts()), event: "staff.reading-texts-loaded" }));
    return;
  }

  const loaded = await loadOfficialCurricula({ release, source });

  const sum = (key: "added" | "changed" | "replaced" | "same") =>
    loaded.reduce((total, framework) => total + framework[key], 0);

  logInfo(
    JSON.stringify({
      added: sum("added"),
      changed: sum("changed"),
      event: "staff.curricula-loaded",
      frameworks: loaded.length,
      release,
      replaced: sum("replaced"),
      same: sum("same"),
      source,
    }),
  );
}
