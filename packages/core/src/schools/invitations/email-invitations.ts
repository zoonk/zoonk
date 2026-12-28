import "server-only";
import { sendSchoolFamilyInvitation } from "@zoonk/auth/school-emails";
import { getBaseUrl } from "@zoonk/utils/origin";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { readAccount } from "../access/signed-in-adult";
import { inviteFamilies, inviteStaff } from "./invite";
import { sendInvitations, sendLetters } from "./send-invitations";

type ToEmail = { email: string; personId: string };

/** Makes each person's invitation and emails it. Refused whole where a school nobody confirmed has none left to send. */
export async function emailInvitations({
  people,
  school,
  schoolId,
}: {
  people: readonly ToEmail[];
  school: string;
  schoolId: string;
}): Promise<SchoolAnswer<{ sent: number; unsent: string[] }>> {
  const emails = new Map(people.map(({ email, personId }) => [personId, email.toLowerCase()]));

  const answer = await changeSchool(inviteStaff, {
    emails: Object.fromEntries(emails),
    isNew: false,
    personIds: [...emails.keys()],
    schoolId,
  });

  if (answer.status !== "ready") {
    return answer;
  }

  const { invited, language } = answer.data;

  const data = await sendInvitations({
    app: getBaseUrl(),
    by: await readAccount(),
    emails,
    invited,
    language,
    school,
    schoolId,
  });

  return { data, status: "ready" };
}

/** Emails the adults of a class their way in, at the address the school has for each. Whoever has none is left out. */
export async function emailFamilies(asked: {
  classId: string;
  personIds: string[];
}): Promise<SchoolAnswer<{ sent: number; unsent: string[] }>> {
  const answer = await changeSchool(inviteFamilies, { ...asked, byEmail: true, isNew: false });

  if (answer.status !== "ready") {
    return answer;
  }

  const { invited, school } = answer.data;
  const childrenOf = new Map(invited.map(({ children, personId }) => [personId, children]));

  const data = await sendLetters({
    app: getBaseUrl(),
    letters: invited.map(({ email, ...one }) => ({ ...one, email: email ?? "" })),
    schoolId: school.id,
    send: ({ email, language, personId, url }) =>
      sendSchoolFamilyInvitation({
        children: (childrenOf.get(personId) ?? []).map(({ name }) => name),
        email,
        language,
        school: school.name,
        url,
      }),
  });

  return { data, status: "ready" };
}
