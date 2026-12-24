import "server-only";
import { runWithAiClosed } from "@zoonk/ai/ai-lock";
import { writeSchoolHistory } from "../history/write-history";
import { isPrivateArea } from "./areas";
import { checkOpen } from "./check-open";
import { givesArea } from "./covers";
import { type ListCapability, type SeeCapability } from "./define-school-capability";
import {
  findAllowed,
  isPastSecondStep,
  readActorName,
  toActor,
  toAsked,
  toGiven,
} from "./find-allowed";
import { type Grant, listGrants } from "./grants";
import { openSchools } from "./in-schools";
import { getReach } from "./reach";
import { type SchoolReader } from "./reader";
import { NOT_FOUND, type Outcome } from "./school-answer";
import { toSchoolTarget } from "./targets";

async function runSee({
  capability,
  reader,
  sent,
}: {
  capability: SeeCapability;
  reader: SchoolReader;
  sent: unknown;
}): Promise<Outcome> {
  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const isPast = await isPastSecondStep({ capability, needed: false, reader });

  const isPrivate = isPrivateArea(capability.area) && !capability.namesNobody;
  const run = await prepared.load();
  const now = new Date();
  const read = reader.schools.map(({ id }) => id);

  const outcome = await openSchools<Outcome>(
    { read, writes: isPrivate },
    async ({ db, narrow }) => {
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

      if (isPrivate || read.length > 1) {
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
    },
  );

  return outcome.status === "ready"
    ? { data: await prepared.complete(outcome.data), status: "ready" }
    : outcome;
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

async function runList({
  capability,
  reader,
  sent,
}: {
  capability: ListCapability;
  reader: SchoolReader;
  sent: unknown;
}): Promise<Outcome> {
  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const { from } = prepared;
  const asked = toAsked(capability);

  const schools = reader.schools.filter(
    (school) =>
      (from === "everySchool" || school.id === from.school) &&
      checkOpen(school, asked) !== "absent",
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
  // A town's own row says what its people may do, so it stays named until the grants are read.
  const read = reader.schools.map(({ id }) => id);

  const outcome = await openSchools<Outcome>(
    { read, writes: isPrivate },
    async ({ db, narrow }) => {
      const every =
        reader.pageGrants ??
        (await listGrants({ caller: reader.caller, db, now, schools: reader.schools }));

      const listed = schools.map(({ id }) => id);

      const grants = every
        .filter(
          (grant) =>
            givesArea({ asked, grant, schools: reader.schools }) &&
            listed.some((id) => isOfSchool(grant, id)),
        )
        .map((grant) => cutToSchools(grant, listed));

      const [grant] = grants;

      if (from !== "everySchool" && !grant) {
        return NOT_FOUND;
      }

      if (!isPast) {
        return { status: "secondStepNeeded" };
      }

      const name = isPrivate && grant ? await readActorName({ db, personId: grant.personId }) : "";

      if (from !== "everySchool" && only) {
        await narrow(only);
      }

      const personIds = [...new Set(grants.map(({ personId }) => personId))];
      const reach = getReach({ area: capability.area, db, grants, now, schools });
      const data = capability.output.parse(await prepared.run({ now, personIds, reach, schools }));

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
    },
  );

  return outcome.status === "ready"
    ? { data: await prepared.complete(outcome.data), status: "ready" }
    : outcome;
}

/** Nothing a school's code runs reaches a model, unless the school's own gate opens it inside. */
export function runRead({
  capability,
  reader,
  sent,
}: {
  capability: ListCapability | SeeCapability;
  reader: SchoolReader;
  sent: unknown;
}): Promise<Outcome> {
  return runWithAiClosed(() =>
    capability.kind === "list"
      ? runList({ capability, reader, sent })
      : runSee({ capability, reader, sent }),
  );
}
