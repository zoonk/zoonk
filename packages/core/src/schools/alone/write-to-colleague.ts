import "server-only";
import { sendColleagueAsk } from "@zoonk/auth/teacher-alone-emails";
import { getBaseUrl } from "@zoonk/utils/origin";
import { type z } from "zod";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { workInSchool } from "../access/work-in-school";
import { sendLetters } from "../invitations/send-invitations";
import { makeKeyLink } from "../keys/derive-key";
import { listLiveKeys } from "../keys/live-keys";
import { getSchoolLanguage } from "../messages/read-message";
import { agreeToLetStudentsIn } from "./ask-admission";
import { writeColleagueAgain } from "./ask-colleague-again";
import { readOpenAdmission } from "./open-admission";

/** Everything the letter needs, read from what was saved: nothing in it comes from the page that asked. */
async function readLetter(schoolId: string) {
  return workInSchool(schoolId, async ({ db, school }) => {
    const open = await readOpenAdmission(db);
    const personId = open?.colleagueId;

    const [key] = personId
      ? await listLiveKeys({ db, kind: "invitation", now: new Date(), owners: [{ personId }] })
      : [];

    return open?.acceptedByName && open.email && open.colleagueEmail && personId && key
      ? {
          by: { email: open.email, name: open.acceptedByName },
          letter: {
            email: open.colleagueEmail,
            isOnItsWay: false,
            language: getSchoolLanguage(school),
            link: makeKeyLink(key),
            name: open.colleagueName ?? "",
            personId,
          },
          school: open.schoolName,
        }
      : null;
  });
}

/** Emails the colleague their own link. The teacher never sees it, or they could answer for them. */
async function sendLetter(schoolId: string): Promise<boolean> {
  const read = await readLetter(schoolId);

  if (!read) {
    return false;
  }

  const { by, letter, school } = read;

  const { unsent } = await sendLetters({
    app: getBaseUrl(),
    letters: [letter],
    page: "/colleague",
    schoolId,
    send: ({ email, language, url }) => sendColleagueAsk({ by, email, language, school, url }),
  });

  return unsent.length === 0;
}

type Written = SchoolAnswer<{
  /** It's saved, and the letter didn't leave. Asking again sends it. */
  isSent: boolean;
}>;

async function sendWhatIsOwed(
  answer: SchoolAnswer<{ isOnItsWay: boolean }>,
  schoolId: string,
): Promise<Written> {
  return answer.status === "ready"
    ? { data: { isSent: answer.data.isOnItsWay || (await sendLetter(schoolId)) }, status: "ready" }
    : answer;
}

export async function askToLetStudentsIn(
  sent: z.input<typeof agreeToLetStudentsIn.input>,
): Promise<Written> {
  return sendWhatIsOwed(await changeSchool(agreeToLetStudentsIn, sent), sent.schoolId);
}

export async function askColleagueAgain(schoolId: string): Promise<Written> {
  return sendWhatIsOwed(await changeSchool(writeColleagueAgain, { schoolId }), schoolId);
}
