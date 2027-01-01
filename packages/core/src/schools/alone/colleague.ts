import "server-only";
import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { after } from "next/server";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb, besideSchools } from "../access/in-schools";
import { isOldEnoughToGetIn } from "../access/lets-in";
import { getSchoolTag } from "../access/school-tags";
import { toSchoolTarget } from "../access/targets";
import { workInSchool } from "../access/work-in-school";
import { writeSchoolHistory } from "../history/write-history";
import { findInvitation } from "../invitations/find-invitation";
import { joinSchool } from "../invitations/join-school";
import { findAccountId } from "../invitations/read-accounts-outside";
import { isForGrownUps } from "../places/grown-ups";
import { liveRole } from "../roles/role-rules";
import {
  COLLEAGUE_ROLE,
  closeAdmission,
  endColleagues,
  holdSpace,
  leaveTeacherAnswering,
} from "./close-admission";
import { type OwnAdmission, readAdmissionOf, readOpenAdmission } from "./open-admission";
import { tellTeacher } from "./tell-teacher";
import { tellTeam } from "./tell-team";

type Named = { admission: OwnAdmission; colleagueId: string; mailbox: string; schoolId: string };

/**
 * The open request a colleague's link is about. Only the link their own email holds opens it, since that shows they have
 * the mailbox: the code and the square of an invitation don't, and nobody else is told what it was.
 */
async function findNamed(link: string): Promise<Named | { status: "ended" | "notFound" }> {
  const found = await findInvitation({ adult: null, proof: { link } });

  if (typeof found === "string") {
    return { status: found === "notFound" ? "notFound" : "ended" };
  }

  const { mailbox, personId: colleagueId, schoolId } = found;

  if (mailbox === null) {
    return { status: "notFound" };
  }

  const admission = await workInSchool(schoolId, ({ db }) => readAdmissionOf(db, colleagueId));
  return admission ? { admission, colleagueId, mailbox, schoolId } : { status: "ended" };
}

export type ColleagueAsk = {
  /** What the teacher calls the classes whose students would log in, so none that's too young. Never who is in them. */
  classes: string[];
  colleague: string;
  /** Everyone who studies there is a grown-up. */
  isForGrownUps: boolean;
  saidYes: boolean;
  school: string;
  teacher: { email: string; name: string };
};

/** Who named them, for which classes. Seeing it changes nothing, so a mail filter that opens the link answers nothing. */
export async function seeColleagueAsk(
  link: string,
): Promise<{ ask: ColleagueAsk; status: "ready" } | { status: "ended" | "notFound" }> {
  const named = await findNamed(link);

  if ("status" in named) {
    return named;
  }

  const { admission, schoolId } = named;

  const about = await workInSchool(schoolId, async ({ db: client, school }) => ({
    classes: await client.query.schoolClasses.findMany({
      columns: { gradeKeys: true, name: true },
      orderBy: { name: "asc" },
      where: { year: { state: "open" } },
    }),
    isForGrownUps: isForGrownUps(school.settings.place),
    // What would open once it's approved.
    school: { ...school, admitsStudents: true },
  }));

  return about
    ? {
        ask: {
          classes: about.classes.flatMap(({ gradeKeys, name }) =>
            isOldEnoughToGetIn({ gradeKeys, school: about.school }) ? [name] : [],
          ),
          colleague: admission.colleagueName ?? "",
          isForGrownUps: about.isForGrownUps,
          saidYes: admission.colleagueSaidYesAt !== null,
          school: admission.schoolName,
          teacher: { email: admission.email ?? "", name: admission.acceptedByName ?? "" },
        },
        status: "ready",
      }
    : { status: "notFound" };
}

/** Whether the mailbox's account is somebody else of this space already, such as the teacher under another address. */
async function isSomeoneElse({ colleagueId, mailbox, schoolId }: Named): Promise<boolean> {
  const userId = await findAccountId(mailbox);

  const login =
    userId === null
      ? null
      : await workInSchool(schoolId, ({ db }) =>
          db.query.schoolLogins.findFirst({ columns: { personId: true }, where: { userId } }),
        );

  return Boolean(login) && login?.personId !== colleagueId;
}

/** What a colleague answers, with the space held and the request read again, or null when it closed meanwhile. */
async function answerHeld<Answer>(
  { colleagueId, schoolId }: Named,
  answer: (held: { admission: OwnAdmission; db: SchoolsDb }) => Promise<Answer>,
): Promise<Answer | null> {
  const answered = await workInSchool(schoolId, async ({ db }) => {
    await besideSchools(db, (tx) => holdSpace(tx, schoolId));
    const admission = await readAdmissionOf(db, colleagueId);
    return admission && { said: await answer({ admission, db }) };
  });

  return answered?.said ?? null;
}

/** Their yes, once: whoever presses twice, or in two tabs, said it once. */
function keepYes(named: Named): Promise<"first" | "kept" | null> {
  const { colleagueId, schoolId } = named;

  return answerHeld(named, async ({ admission, db }) => {
    if (admission.colleagueSaidYesAt) {
      return "kept" as const;
    }

    await besideSchools(db, (tx) =>
      tx
        .update(tables.schoolAdmissions)
        .set({ colleagueSaidYesAt: new Date() })
        .where(eq(tables.schoolAdmissions.id, admission.id)),
    );

    await writeSchoolHistory({
      db,
      entry: {
        action: "change",
        actor: { name: admission.colleagueName ?? "", personId: colleagueId, role: COLLEAGUE_ROLE },
        after: { saidYes: true },
        area: "settings",
        before: null,
        capability: "answerTeacherAlone",
        target: toSchoolTarget(schoolId),
      },
    });

    return "first" as const;
  });
}

function clearSpace(schoolId: string): void {
  revalidateCacheTags(
    (["keys", "people", "roles", "settings"] as const).map((area) =>
      getSchoolTag({ area, schoolId }),
    ),
  );
}

export type ColleagueYes =
  | { status: "yes" }
  | Exclude<Awaited<ReturnType<typeof joinSchool>>, { status: "ready" }>;

/**
 * "Yes": they log in as themselves, since that's how they read who asked for them, and only then does it count. An
 * address with an account is asked for a code, as any invitation does.
 */
export async function sayYesAsColleague({
  code,
  link,
}: {
  code: string | null;
  link: string;
}): Promise<ColleagueYes> {
  const named = await findNamed(link);

  if ("status" in named) {
    return named;
  }

  if (await isSomeoneElse(named)) {
    return { status: "otherPerson" };
  }

  const joined = await joinSchool({ link }, code);

  if (joined.status !== "ready") {
    return joined;
  }

  const kept = await keepYes(named);

  if (!kept) {
    return { status: "ended" };
  }

  if (kept === "first") {
    const { admission, schoolId } = named;
    clearSpace(schoolId);

    await tellTeam({
      schoolId,
      subject: `${admission.acceptedByName ?? "A teacher"} asks to let their students log in`,
      words: `They teach at ${admission.schoolName}, and their colleague said yes. Check both before you approve it.`,
    });
  }

  return { status: "yes" };
}

/**
 * "That's not me". Nobody has to log in to say it, and the request stops there. After a yes it's how they leave, and then
 * no student of that teacher gets in.
 */
export async function sayNotMe(
  link: string,
): Promise<{ status: "ended" | "notFound" | "stopped" }> {
  const named = await findNamed(link);

  if ("status" in named) {
    return named;
  }

  const { colleagueId, schoolId } = named;

  const closed = await answerHeld(named, async ({ admission, db }) => {
    const by = admission.colleagueSaidYesAt
      ? ("colleagueLeft" as const)
      : ("colleagueSaidNo" as const);

    await besideSchools(db, (tx) =>
      closeAdmission(tx, {
        actor: { name: admission.colleagueName ?? "", personId: colleagueId, role: COLLEAGUE_ROLE },
        admissionId: admission.id,
        by,
        now: new Date(),
        schoolId,
      }),
    );

    return { admission, by };
  });

  if (!closed) {
    return { status: "ended" };
  }

  clearSpace(schoolId);

  const { acceptedByName, email, schoolName } = closed.admission;
  const teacher = `${acceptedByName ?? "A teacher"} (${email ?? "no address"})`;

  await tellTeam({
    schoolId,
    ...(closed.by === "colleagueSaidNo"
      ? {
          subject: `somebody named by ${acceptedByName ?? "a teacher"} says it isn't them`,
          words: `${teacher} says they teach at ${schoolName}. Whoever has the colleague's address says it isn't them, so the request stopped.`,
        }
      : {
          subject: `the colleague of ${acceptedByName ?? "a teacher"} left`,
          words: `${teacher} has nobody else who answers their students, so nobody logs in there now.`,
        }),
  });

  await tellTeacher({ news: closed.by, schoolId });
  return { status: "stopped" };
}

/**
 * The same from inside, for a colleague who's logged in and doesn't want to answer anymore. After our team stopped the
 * teacher there's nothing left to close, and they still may leave.
 */
export const stopAnswering = defineSchoolChange({
  alsoChanges: ["keys", "people", "roles", "settings"],
  area: "asks",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "stopAnswering",
  output: z.object({ isClosed: z.boolean() }),
  run: async ({ actor, db: client, now, school }) => {
    const job = await client.query.schoolRoles.findFirst({
      columns: { id: true },
      where: { ...liveRole(now), personId: actor.personId, role: COLLEAGUE_ROLE },
    });

    if (!job) {
      return refuse("notYours");
    }

    await besideSchools(client, (tx) => holdSpace(tx, school.id));

    // Read with this school's rights alone: beside them, it could be another teacher's.
    const open = await readOpenAdmission(client);
    const isClosed = open?.colleagueId === actor.personId;

    if (isClosed) {
      await besideSchools(client, (tx) =>
        closeAdmission(tx, {
          actor: { name: open.colleagueName ?? "", personId: actor.personId, role: COLLEAGUE_ROLE },
          admissionId: open.id,
          by: "colleagueLeft",
          now,
          schoolId: school.id,
        }),
      );
    } else {
      await besideSchools(client, (tx) => leaveTeacherAnswering(tx, school.id));
      await endColleagues(client, { now, onlyId: actor.personId });
    }

    return { after: { answers: false }, before: null, output: { isClosed } };
  },
  starts: ({ output: { isClosed } }, { schoolId }) => {
    if (isClosed) {
      after(() => tellTeacher({ news: "colleagueLeft", schoolId }));
    }
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
