import "server-only";
import { eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb, besideSchools } from "../access/in-schools";
import { letsStudentsIn } from "../access/lets-in";
import { type SchoolFacts } from "../access/school-facts";
import { readPersonName } from "../imports/read-person-name";
import { claimEmails } from "../invitations/claim-emails";
import { keepEmail } from "../invitations/keep-email";
import { makeInvitations } from "../invitations/make-invitations";
import { toSchoolSearch } from "../official-schools/official-school";
import { isForGrownUps } from "../places/grown-ups";
import { findSchoolPlace } from "../schools/school-place";
import { ADMISSION_VERSIONS, getAdmissionVersion } from "./admission-version";
import { COLLEAGUE_ROLE, closeAdmission, holdSpace } from "./close-admission";
import { type OwnAdmission, readAgeAlone, readOpenAdmission } from "./open-admission";
import {
  getMailDomain,
  isPublicAddress,
  isSameMailbox,
  schoolAddressSchema,
} from "./school-address";

const MAX_TEXT = 120;
/** Each one writes to somebody who may never have heard of the teacher. */
const MOST_ASKS_A_DAY = 3;
const COUNTRY_CODE = 2;

const text = z.string().trim().min(1).max(MAX_TEXT);
const onSchool = z.strictObject({ schoolId: uuidSchema() });
const target = ({ schoolId }: { schoolId: string }) => ({ school: schoolId });

/** Only a teacher alone asks, and only in a place whose law clearly lets one. */
function mustBeAbleToAsk(school: SchoolFacts): void {
  if (readAgeAlone(school) === null) {
    refuse("notHere");
  }
}

/**
 * The request the teacher is still filling in. One that was approved and has lost one of its two people counts as over,
 * so another can take its place.
 */
async function readDraft({
  db,
  now,
  personId,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: SchoolFacts;
}): Promise<OwnAdmission | null> {
  const open = await readOpenAdmission(db);

  if (!open?.acceptedAt) {
    return open;
  }

  if (open.approvedAt === null || (await letsStudentsIn({ db, now, school }))) {
    return refuse("alreadyAsked");
  }

  await besideSchools(db, async (tx) => {
    await holdSpace(tx, school.id);

    await closeAdmission(tx, {
      actor: { name: open.acceptedByName ?? "", personId, role: "" },
      admissionId: open.id,
      by: "teacherTookBack",
      now,
      schoolId: school.id,
    });
  });

  return null;
}

const placeSchema = z.discriminatedUnion("from", [
  z.strictObject({ from: z.literal("list"), officialSchoolId: uuidSchema() }),
  z.strictObject({ from: z.literal("typed"), name: text, town: text.nullable() }),
]);

/** What our list says of a school in the teacher's own country, or what they typed. */
async function readTeachingPlace({
  db,
  place,
  school,
}: {
  db: SchoolsDb;
  place: z.output<typeof placeSchema>;
  school: SchoolFacts;
}) {
  if (place.from === "typed") {
    return { name: place.name, officialSchoolId: null, town: place.town };
  }

  const listed = await db.query.officialSchools.findFirst({
    where: { id: place.officialSchoolId },
  });

  const isInCountry = listed?.place.slice(0, COUNTRY_CODE) === school.place.slice(0, COUNTRY_CODE);

  return listed && isInCountry
    ? { name: listed.name, officialSchoolId: listed.id, town: listed.town }
    : refuse("notFound");
}

/** "Where do you teach?" Another school than before asks for the address there again. */
export const sayWhereYouTeach = defineSchoolChange({
  area: "settings",
  input: onSchool.extend({ place: placeSchema }),
  name: "sayWhereYouTeach",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { place }) => {
    mustBeAbleToAsk(school);

    const draft = await readDraft({ db, now, personId: actor.personId, school });
    const { name, officialSchoolId, town } = await readTeachingPlace({ db, place, school });

    if (draft) {
      await db
        .update(tables.schoolAdmissions)
        .set({ officialSchoolId, schoolName: name, schoolTown: town })
        .where(eq(tables.schoolAdmissions.id, draft.id));

      const isSame = draft.schoolName === name && draft.officialSchoolId === officialSchoolId;

      if (!isSame && draft.email) {
        await besideSchools(db, (tx) =>
          tx
            .update(tables.schoolAdmissions)
            .set({ colleagueEmail: null, colleagueName: null, email: null })
            .where(eq(tables.schoolAdmissions.id, draft.id)),
        );
      }
    } else {
      // Drizzle's insert names every column, and what a code, a colleague or our team says is closed to the teacher.
      const { rows } = await db.execute<{ id: string }>(sql`
        INSERT INTO school_admissions (asked_by_id, official_school_id, school_name, school_town)
        VALUES (${actor.personId}::uuid, ${officialSchoolId}::uuid, ${name}, ${town})
        ON CONFLICT DO NOTHING RETURNING id`);

      // Another tab was first.
      if (rows.length === 0) {
        return refuse("changed");
      }
    }

    return { after: { school: name }, before: { school: draft?.schoolName ?? null }, output: {} };
  },
  target,
});

/**
 * The teacher's own address at their school. `email` is a claim: only `proveSchoolEmail` calls this, once the code it
 * sent there came back right. Never mark it `isOnPhone`.
 */
export const keepSchoolEmail = defineSchoolChange({
  area: "settings",
  input: onSchool.extend({ email: schoolAddressSchema }),
  name: "keepSchoolEmail",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { email }) => {
    mustBeAbleToAsk(school);
    const draft = await readDraft({ db, now, personId: actor.personId, school });

    if (!draft) {
      return refuse("notFound");
    }

    if (isPublicAddress(email)) {
      return refuse("publicAddress");
    }

    // The colleague works at the same school, so another domain asks for them again.
    const keepsColleague =
      draft.colleagueEmail !== null &&
      getMailDomain(draft.colleagueEmail) === getMailDomain(email) &&
      !isSameMailbox(draft.colleagueEmail, email);

    await besideSchools(db, (tx) =>
      tx
        .update(tables.schoolAdmissions)
        .set({ email, ...(!keepsColleague && { colleagueEmail: null, colleagueName: null }) })
        .where(eq(tables.schoolAdmissions.id, draft.id)),
    );

    return { after: { proved: true }, before: null, output: {} };
  },
  target,
});

/** The addresses this teacher is known by: the one they proved, and their own account's. */
async function readOwnAddresses(
  db: SchoolsDb,
  { email, personId }: { email: string; personId: string },
): Promise<string[]> {
  const login = await besideSchools(db, (tx) =>
    tx.query.schoolLogins.findFirst({
      columns: {},
      where: { personId },
      with: { user: { columns: { email: true } } },
    }),
  );

  return [email, ...(login ? [login.user.email.toLowerCase()] : [])];
}

/** "Who else can your students ask for?" A colleague at the same address's domain, and never the teacher again. */
export const nameColleague = defineSchoolChange({
  area: "settings",
  input: onSchool.extend({ email: schoolAddressSchema, name: text }),
  name: "nameColleague",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { email, name }) => {
    mustBeAbleToAsk(school);
    const { personId } = actor;
    const draft = await readDraft({ db, now, personId, school });

    if (!draft?.email) {
      return refuse("notFound");
    }

    if (getMailDomain(email) !== getMailDomain(draft.email)) {
      return refuse("otherDomain");
    }

    const own = await readOwnAddresses(db, { email: draft.email, personId });

    if (own.some((address) => isSameMailbox(address, email))) {
      return refuse("ownAddress");
    }

    // A student has an address at the school too, and can't be who the others ask for.
    if (await db.$count(tables.studentEmails, eq(tables.studentEmails.address, email))) {
      return refuse("studentEmail");
    }

    await db
      .update(tables.schoolAdmissions)
      .set({ colleagueEmail: email, colleagueName: name })
      .where(eq(tables.schoolAdmissions.id, draft.id));

    return { after: { colleague: name }, before: { colleague: draft.colleagueName }, output: {} };
  },
  target,
});

/** The colleague as somebody of the space, with no right of any kind there. */
async function addColleague({
  db,
  email,
  language,
  name,
}: {
  db: SchoolsDb;
  email: string;
  language: string;
  name: string;
}): Promise<string> {
  const read = readPersonName({ language, text: name }) ?? {
    calledName: null,
    familyName: null,
    givenName: name,
  };

  const { id } = foundRow(
    await db
      .insert(tables.schoolPeople)
      .values({ ...read, searchName: toSchoolSearch(read.givenName, read.familyName) })
      .returning({ id: tables.schoolPeople.id }),
  );

  await db
    .insert(tables.schoolRoles)
    .values({ personId: id, reach: "school", role: COLLEAGUE_ROLE });

  await keepEmail({ db, email, personId: id });
  return id;
}

const letterSchema = z.object({
  /** It was just emailed, so it isn't sent again. */
  isOnItsWay: z.boolean(),
});

/** One letter to the colleague, counted with everything else this space emails. */
async function inviteColleague({
  actorId,
  colleague: { email, id, name },
  db,
  now,
  school,
}: {
  actorId: string;
  colleague: { email: string; id: string; name: string };
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<z.output<typeof letterSchema>> {
  const [invited] = await makeInvitations({
    db,
    isNew: false,
    now,
    people: [{ email, id, name, roles: [COLLEAGUE_ROLE] }],
  });

  if (!invited) {
    throw new Error(`No invitation was made for the colleague of ${school.id}`);
  }

  const { isOnItsWay } = invited;
  await claimEmails({ count: isOnItsWay ? 0 : 1, db, personId: actorId, school });
  return { isOnItsWay };
}

/** "I agree": the colleague is written to, and nothing opens until they and our team say yes. */
export const agreeToLetStudentsIn = defineSchoolChange({
  alsoChanges: ["people", "roles"],
  area: "settings",
  input: onSchool.extend({
    name: text,
    version: z.enum([ADMISSION_VERSIONS.grownUps, ADMISSION_VERSIONS.students]),
  }),
  name: "agreeToLetStudentsIn",
  output: letterSchema,
  run: async ({ actor, db, now, school }, { name, version }) => {
    mustBeAbleToAsk(school);
    const draft = await readDraft({ db, now, personId: actor.personId, school });

    if (!draft?.email || !draft.colleagueEmail || !draft.colleagueName) {
      return refuse("notFound");
    }

    // The words are the ones for who studies there, whatever the page showed.
    if (version !== getAdmissionVersion({ isForGrownUps: isForGrownUps(school.settings.place) })) {
      return refuse("changed");
    }

    const today = await db.$count(
      tables.schoolAdmissions,
      matching.schoolAdmissions({ acceptedAt: { gt: new Date(now.getTime() - MS_PER_DAY) } }),
    );

    if (today >= MOST_ASKS_A_DAY) {
      return refuse("tooManyEmails");
    }

    const colleague = { email: draft.colleagueEmail, name: draft.colleagueName };
    const [language = "en"] = findSchoolPlace(school).languages;
    const colleagueId = await addColleague({ ...colleague, db, language });

    await db
      .update(tables.schoolAdmissions)
      .set({ acceptedAt: now, acceptedByName: name, colleagueId, version })
      .where(matching.schoolAdmissions({ acceptedAt: { isNull: true }, id: draft.id }));

    return {
      after: { colleague: colleague.name, name, school: draft.schoolName, version },
      before: null,
      output: await inviteColleague({
        actorId: actor.personId,
        colleague: { ...colleague, id: colleagueId },
        db,
        now,
        school,
      }),
    };
  },
  target,
});

/** The request a colleague hasn't answered yet. */
async function readWaiting(db: SchoolsDb) {
  const open = await readOpenAdmission(db);
  const { colleagueEmail: email, colleagueId: id, colleagueName: name } = open ?? {};

  return open?.acceptedAt && !open.colleagueSaidYesAt && email && id && name
    ? { colleague: { email, id, name }, open }
    : refuse("changed");
}

/** The same letter once more, for a colleague who can't find it or whose link is over. */
export const writeColleagueAgain = defineSchoolChange({
  area: "settings",
  input: onSchool,
  name: "writeColleagueAgain",
  output: letterSchema,
  run: async ({ actor, db, now, school }) => {
    mustBeAbleToAsk(school);
    const { colleague } = await readWaiting(db);

    return {
      after: { colleague: colleague.name },
      before: null,
      output: await inviteColleague({ actorId: actor.personId, colleague, db, now, school }),
    };
  },
  target,
});

/** Somebody else than the colleague who didn't answer. What was proved stays, and the teacher agrees again. */
export const askAnotherColleague = defineSchoolChange({
  alsoChanges: ["people", "roles"],
  area: "settings",
  input: onSchool,
  name: "askAnotherColleague",
  output: z.object({}),
  run: async ({ actor, db, now, school }) => {
    mustBeAbleToAsk(school);
    const { colleague, open } = await readWaiting(db);

    await besideSchools(db, async (tx) => {
      await holdSpace(tx, school.id);

      await closeAdmission(tx, {
        actor: { name: open.acceptedByName ?? "", personId: actor.personId, role: actor.role },
        admissionId: open.id,
        by: "teacherTookBack",
        now,
        schoolId: school.id,
      });

      await tx
        .insert(tables.schoolAdmissions)
        .values({
          askedById: actor.personId,
          email: open.email,
          officialSchoolId: open.officialSchoolId,
          schoolId: school.id,
          schoolName: open.schoolName,
          schoolTown: open.schoolTown,
        });
    });

    return { after: { colleague: null }, before: { colleague: colleague.name }, output: {} };
  },
  target,
});
