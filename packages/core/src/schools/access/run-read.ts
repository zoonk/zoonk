import "server-only";
import { runWithAiClosed } from "@zoonk/ai/ai-lock";
import { writeSchoolHistory } from "../history/write-history";
import { type SchoolArea, isPrivateArea } from "./areas";
import { checkOpen } from "./check-open";
import { givesArea } from "./covers";
import {
  type ListCapability,
  type ListedFrom,
  SchoolRefusalError,
  type SeeCapability,
} from "./define-school-capability";
import {
  findAllowed,
  isPastSecondStep,
  readActorName,
  toActor,
  toAsked,
  toGiven,
} from "./find-allowed";
import { type Grant, listGrants } from "./grants";
import { type OpenedSchools, openSchools } from "./in-schools";
import { getReach } from "./reach";
import { type Asking, type SchoolReader } from "./reader";
import { NOT_FOUND, type Outcome } from "./school-answer";
import { type SchoolFacts } from "./school-facts";
import { toSchoolTarget } from "./targets";

type OpenRead = {
  isPrivate: boolean;
  prepared: { complete: (answer: unknown) => Promise<unknown> };
  reader: SchoolReader;
};

/** Reads with this caller's schools open, and adds what's everyone's once they're closed. */
async function readInSchools(
  { isPrivate, prepared, reader }: OpenRead,
  read: (opened: OpenedSchools) => Promise<Outcome>,
): Promise<Outcome> {
  // A town's own row says what its people may do, so it stays named until the grants are read.
  const ids = reader.schools.map(({ id }) => id);

  const outcome = await openSchools({ read: ids, writes: isPrivate }, read).catch(
    (error: unknown): Outcome => {
      if (error instanceof SchoolRefusalError) {
        return { reason: error.reason, status: "refused" };
      }

      throw error;
    },
  );

  return outcome.status === "ready"
    ? { data: await prepared.complete(outcome.data), status: "ready" }
    : outcome;
}

async function runSee({ capability, reader, sent }: Asking<SeeCapability>): Promise<Outcome> {
  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const isPast = await isPastSecondStep({ capability, needed: false, reader });

  const isPrivate = isPrivateArea(capability.area) && !capability.namesNobody;
  const run = await prepared.load();
  const now = new Date();

  return readInSchools({ isPrivate, prepared, reader }, async ({ db, narrow }) => {
    const asked = toAsked(capability);
    const found = await findAllowed({ asked, db, now, reader, target: prepared.target });
    const [grant] = found?.grants ?? [];

    if (!found || !grant) {
      return NOT_FOUND;
    }

    if (!isPast) {
      return { status: "secondStepNeeded" };
    }

    const name = isPrivate ? await readActorName({ db, personId: grant.personId }) : "";

    if (isPrivate || reader.schools.length > 1) {
      await narrow(found.school);
    }

    const given = toGiven({ area: capability.area, db, found, grant, now });
    const data = capability.output.parse(await run(given));

    if (isPrivate) {
      await writeSchoolHistory({
        db,
        entry: {
          ...asked,
          action: "see",
          actor: { ...given.actor, name },
          after: null,
          before: null,
          capability: capability.name,
          target: found.target,
        },
      });
    }

    return { data, status: "ready" };
  });
}

function isOfSchool(grant: Grant, schoolId: string): boolean {
  return grant.audience === "staff" && grant.reach.kind === "school"
    ? grant.reach.schoolIds.includes(schoolId)
    : grant.schoolId === schoolId;
}

/** A town's role reaches many schools, and a list only the ones it was asked for whose plan has this. */
function cutToSchools(grant: Grant, schoolIds: readonly string[]): Grant {
  return grant.audience === "staff" && grant.reach.kind === "school"
    ? {
        ...grant,
        reach: {
          kind: "school",
          schoolIds: grant.reach.schoolIds.filter((id) => schoolIds.includes(id)),
        },
      }
    : grant;
}

function listFrom(from: ListedFrom, schools: readonly SchoolFacts[]): readonly SchoolFacts[] {
  if (from === "everySchool") {
    return schools;
  }

  if ("school" in from) {
    return schools.filter(({ id }) => id === from.school);
  }

  return schools.some(({ id, kind }) => id === from.town && kind === "network")
    ? schools.filter(({ id, parentId }) => id === from.town || parentId === from.town)
    : [];
}

/** One whose schools try for themselves. It has no records of its own, and what its schools show is by their plans. */
const isTownWithoutPlan = (from: ListedFrom, { id, plan }: SchoolFacts) =>
  from !== "everySchool" && "town" in from && id === from.town && plan.state === "none";

/** A town's numbers are for a job at the town, and not for one at a school of it. */
const isGivenAt = (from: ListedFrom, grant: Grant) =>
  from === "everySchool" ||
  "school" in from ||
  (grant.audience === "staff" && grant.schoolId === from.town);

async function runList({ capability, reader, sent }: Asking<ListCapability>): Promise<Outcome> {
  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const { from } = prepared;
  const asked = toAsked(capability);

  const schools = listFrom(from, reader.schools).filter(
    (school) => checkOpen(school, asked) !== "absent" || isTownWithoutPlan(from, school),
  );

  const [only] = schools;
  const isPrivate = isPrivateArea(capability.area);

  if (from !== "everySchool" && !only) {
    return NOT_FOUND;
  }

  if (isPrivate && from === "everySchool") {
    throw new TypeError(`${capability.name} is private, so it's opened for one school at a time.`);
  }

  const isPast = await isPastSecondStep({ capability, needed: false, reader });
  const now = new Date();

  return readInSchools({ isPrivate, prepared, reader }, async ({ db, narrow, narrowTo }) => {
    const every =
      reader.pageGrants ??
      (await listGrants({ caller: reader.caller, db, now, schools: reader.schools }));

    const listed = schools.map(({ id }) => id);

    const here = every.filter(
      (grant) => isGivenAt(from, grant) && listed.some((id) => isOfSchool(grant, id)),
    );

    // One same job gives the area and reaches the school: what two of them give is never added up.
    const maySee = (area: SchoolArea, schoolId: string) =>
      here.some(
        (grant) =>
          isOfSchool(grant, schoolId) &&
          givesArea({ asked: { ...asked, action: "see", area }, grant, schools: reader.schools }),
      );

    const grants = here
      .filter((grant) => givesArea({ asked, grant, schools: reader.schools }))
      .map((grant) => cutToSchools(grant, listed));

    const [grant] = grants;

    if (from !== "everySchool" && !grant) {
      return NOT_FOUND;
    }

    if (!isPast) {
      return { status: "secondStepNeeded" };
    }

    const name = isPrivate && grant ? await readActorName({ db, personId: grant.personId }) : "";

    if (from !== "everySchool" && "town" in from) {
      await narrowTo(listed);
    } else if (from !== "everySchool" && only) {
      await narrow(only);
    }

    const personIds = [...new Set(grants.map(({ personId }) => personId))];
    const reach = getReach({ area: capability.area, db, grants, now, schools });

    const wholeIds = grants.flatMap((one) =>
      one.audience === "staff" && one.reach.kind === "school" ? one.reach.schoolIds : [],
    );

    const data = capability.output.parse(
      await prepared.run({ maySee, now, personIds, reach, schools, wholeIds }),
    );

    if (isPrivate && grant && only) {
      await writeSchoolHistory({
        db,
        entry: {
          ...asked,
          actor: { ...toActor(grant), name },
          after: null,
          before: null,
          capability: capability.name,
          target: toSchoolTarget(only.id),
        },
      });
    }

    return { data, status: "ready" };
  });
}

/** Nothing a school's code runs reaches a model, unless the school's own gate opens it inside. */
export function runRead({
  capability,
  reader,
  sent,
}: Asking<ListCapability | SeeCapability>): Promise<Outcome> {
  return runWithAiClosed(() =>
    capability.kind === "list"
      ? runList({ capability, reader, sent })
      : runSee({ capability, reader, sent }),
  );
}
