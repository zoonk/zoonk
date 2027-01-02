import "server-only";
import { tables } from "@zoonk/db";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb, besideSchools } from "../access/in-schools";
import { mustBeAbleToAsk, onSchool, toSpace } from "./ask-admission";
import { closeAdmission, holdSpace } from "./close-admission";
import { inviteColleague, letterSchema } from "./invite-colleague";
import { readLastAdmission, readOpenAdmission } from "./open-admission";

/** The request a colleague hasn't answered yet. */
async function readWaiting(db: SchoolsDb) {
  const open = await readOpenAdmission(db);
  const { colleagueEmail: email, colleagueId: id, colleagueName: name } = open ?? {};

  return open?.acceptedAt && !open.colleagueSaidYesAt && email && id && name
    ? { colleague: { email, id, name }, open }
    : refuse("changed");
}

/** That one, or the last one when whoever got the letter said it isn't them. */
async function readUnanswered(db: SchoolsDb) {
  const last = await readLastAdmission(db);

  return last?.colleagueSaidNoAt
    ? { asked: last, colleagueName: last.colleagueName }
    : readWaiting(db).then(({ colleague, open }) => ({
        asked: open,
        colleagueName: colleague.name,
      }));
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
  target: toSpace,
});

/** Somebody else than the colleague who didn't answer, or isn't them. What was proved stays, and the teacher agrees again. */
export const askAnotherColleague = defineSchoolChange({
  alsoChanges: ["people", "roles"],
  area: "settings",
  input: onSchool,
  name: "askAnotherColleague",
  output: z.object({}),
  run: async ({ actor, db, now, school }) => {
    mustBeAbleToAsk(school);
    const { asked, colleagueName } = await readUnanswered(db);

    await besideSchools(db, async (tx) => {
      await holdSpace(tx, school.id);

      if (!asked.colleagueSaidNoAt) {
        await closeAdmission(tx, {
          actor: { name: asked.acceptedByName ?? "", personId: actor.personId, role: actor.role },
          admissionId: asked.id,
          by: "teacherTookBack",
          now,
          schoolId: school.id,
        });
      }

      // Another tab may have asked already, and there's one open at a time.
      await tx
        .insert(tables.schoolAdmissions)
        .values({
          askedById: actor.personId,
          email: asked.email,
          officialSchoolId: asked.officialSchoolId,
          schoolId: school.id,
          schoolName: asked.schoolName,
          schoolTown: asked.schoolTown,
        })
        .onConflictDoNothing();
    });

    return { after: { colleague: null }, before: { colleague: colleagueName }, output: {} };
  },
  target: toSpace,
});
