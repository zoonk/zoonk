import "server-only";
import { logInfo } from "@zoonk/utils/logger";
import { readSharedLibrary } from "../schools/access/shared-library";
import {
  type CurriculumSource,
  loadOfficialCurricula,
} from "../schools/curricula/official-curricula";
import { getRepairActor } from "./_utils/repair-actor";

export type CurriculaRequest = { release: string | null; source: CurriculumSource };

type LoadedFramework = { items: number; name: string; place: string | null; version: string };

type CurriculaLoad =
  | { loaded: LoadedFramework[]; status: "preview" }
  | { status: "forbidden" | "missingScope" | "start" | "unauthorized" };

function listLoaded(): Promise<LoadedFramework[]> {
  return readSharedLibrary(async (db) => {
    const frameworks = await db.curriculumFramework.findMany({
      orderBy: [{ place: "asc" }, { name: "asc" }],
      select: { _count: { select: { items: true } }, name: true, place: true, version: true },
    });

    return frameworks.map(({ _count, ...framework }) => ({ ...framework, items: _count.items }));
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
