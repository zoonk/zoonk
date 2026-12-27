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
  const answer = await changeSchool(inviteStaff, {
    isNew: false,
    personIds: people.map(({ personId }) => personId),
    schoolId,
    toEmail: true,
  });

  if (answer.status !== "ready") {
    return answer;
  }

  const emails = new Map(people.map(({ email, personId }) => [personId, email]));
  const { invited } = answer.data;

  const data = await sendInvitations({
    app: getBaseUrl(),
    by: await readAccount(),
    emails,
    invited,
    school,
    schoolId,
  });

  return { data, status: "ready" };
}
