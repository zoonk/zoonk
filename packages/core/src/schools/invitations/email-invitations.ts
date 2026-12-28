import "server-only";
import { getBaseUrl } from "@zoonk/utils/origin";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { readAccount } from "../access/signed-in-adult";
import { inviteStaff } from "./invite";
import { sendInvitations } from "./send-invitations";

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
