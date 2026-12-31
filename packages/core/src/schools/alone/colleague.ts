import "server-only";
import { type SchoolAdmission, db, eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { besideSchools } from "../access/in-schools";
import { getSchoolTag } from "../access/school-tags";
import { toSchoolTarget } from "../access/targets";
import { workInSchool } from "../access/work-in-school";
import { writeSchoolHistory } from "../history/write-history";
import { type NotOpen, findInvitation } from "../invitations/find-invitation";
import { joinSchool } from "../invitations/join-school";
import { findAccountId } from "../invitations/read-accounts-outside";
import { isForGrownUps } from "../places/grown-ups";
import { COLLEAGUE_ROLE, closeAdmission, holdSpace } from "./close-admission";
import { readAdmissionOf, readOpenAdmission } from "./open-admission";
import { tellTeam } from "./tell-team";

type Named = { admission: SchoolAdmission; colleagueId: string; mailbox: string; schoolId: string };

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

  const admission = await readAdmissionOf({ colleagueId, schoolId });
  return admission ? { admission, colleagueId, mailbox, schoolId } : { status: "ended" };
}

export type ColleagueAsk = {
  /** What the teacher calls the classes whose students would log in. Nothing of who is in them. */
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
      columns: { name: true },
      orderBy: { name: "asc" },
      where: { year: { state: "open" } },
    }),
    isForGrownUps: isForGrownUps(school.settings.place),
  }));

  return about
    ? {
        ask: {
          classes: about.classes.map(({ name }) => name),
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

  if (!userId) {
    return false;
  }

  const login = await db.query.schoolLogins.findFirst({
    columns: { personId: true },
    where: { schoolId, userId },
  });

  return login !== undefined && login.personId !== colleagueId;
}

/** Their yes, once: whoever presses twice, or in two tabs, said it once. False when it closed meanwhile. */
function keepYes({ colleagueId, schoolId }: Named): Promise<"first" | "kept" | null> {
  return db.transaction(async (tx) => {
    await holdSpace(tx, schoolId);
    const admission = await readAdmissionOf({ colleagueId, schoolId }, tx);

    if (!admission) {
      return null;
    }

    if (admission.colleagueSaidYesAt) {
      return "kept";
    }

    await tx
      .update(tables.schoolAdmissions)
      .set({ colleagueSaidYesAt: new Date() })
      .where(eq(tables.schoolAdmissions.id, admission.id));

    return "first";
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
  | { sentTo: string; status: "codeNeeded" }
  | { status: "codeGone" | "codeWrong" | "tooMany" | "yes" }
  | { status: Extract<NotOpen, "ended" | "notFound" | "otherPerson"> };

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
    switch (joined.status) {
      case "codeNeeded":
        return joined;
      case "codeGone":
      case "codeWrong":
      case "notFound":
      case "otherPerson":
      case "tooMany":
        return { status: joined.status };
      default:
        return { status: "ended" };
    }
  }

  const kept = await keepYes(named);

  if (!kept) {
    return { status: "ended" };
  }

  const { admission, colleagueId, schoolId } = named;

  if (kept === "first") {
    await workInSchool(schoolId, ({ db: client }) =>
      writeSchoolHistory({
        db: client,
        entry: {
          action: "change",
          actor: {
            name: admission.colleagueName ?? "",
            personId: colleagueId,
            role: COLLEAGUE_ROLE,
          },
          after: { saidYes: true },
          area: "settings",
          before: null,
          capability: "answerTeacherAlone",
          target: toSchoolTarget(schoolId),
        },
      }),
    );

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

  const closed = await db.transaction(async (tx) => {
    await holdSpace(tx, schoolId);
    const admission = await readAdmissionOf({ colleagueId, schoolId }, tx);

    if (!admission) {
      return null;
    }

    const by = admission.colleagueSaidYesAt ? "colleagueLeft" : "colleagueSaidNo";

    await closeAdmission(tx, {
      actor: { name: admission.colleagueName ?? "", personId: colleagueId, role: COLLEAGUE_ROLE },
      admissionId: admission.id,
      by,
      now: new Date(),
      schoolId,
    });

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

  return { status: "stopped" };
}

/** The same from inside, for a colleague who's logged in and doesn't want to answer anymore. */
export const stopAnswering = defineSchoolChange({
  alsoChanges: ["keys", "people", "roles", "settings"],
  area: "asks",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "stopAnswering",
  output: z.object({}),
  run: async ({ actor, db: client, now, school }) => {
    const open = await readOpenAdmission(client);

    if (!open || open.colleagueId !== actor.personId) {
      return refuse("notYours");
    }

    await besideSchools(client, async (tx) => {
      await holdSpace(tx, school.id);

      await closeAdmission(tx, {
        actor: { name: open.colleagueName ?? "", personId: actor.personId, role: COLLEAGUE_ROLE },
        admissionId: open.id,
        by: "colleagueLeft",
        now,
        schoolId: school.id,
      });
    });

    return { after: { answers: false }, before: null, output: {} };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
