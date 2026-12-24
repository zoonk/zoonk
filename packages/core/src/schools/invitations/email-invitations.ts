import "server-only";
import { getBaseUrl } from "@zoonk/utils/origin";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { inviteStaff } from "./invite";
import { sendInvitations } from "./send-invitations";

type ToEmail = { email: string; personId: string };

/** Makes each person's invitation and emails it. */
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
  });

  if (answer.status !== "ready") {
    return answer;
  }

  const emails = new Map(people.map(({ email, personId }) => [personId, email]));
  const { invited } = answer.data;
  const data = await sendInvitations({ app: getBaseUrl(), emails, invited, school });
  return { data, status: "ready" };
}
