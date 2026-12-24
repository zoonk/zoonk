import "server-only";
import { sendSchoolInvitation } from "@zoonk/auth/school-emails";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getBaseUrl } from "@zoonk/utils/origin";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { inviteStaff } from "./invite";

type ToEmail = { email: string; personId: string };

/** After the `#`, so the address book of no server ever holds what opens it. */
function getInvitationUrl(link: string): string {
  const url = new URL("/join", getBaseUrl());
  url.hash = link;
  return url.toString();
}

/**
 * Makes each person's invitation and emails it. The codes stay as they are when an email fails, so asking
 * again sends the same ones, and `unsent` says whose didn't go.
 */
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

  const results = await Promise.all(
    answer.data.invited.map(async ({ link, name, personId }) => {
      const { error } = await safeAsync(() =>
        sendSchoolInvitation({
          email: emails.get(personId) ?? "",
          person: name,
          school,
          url: getInvitationUrl(link),
        }),
      );

      if (error) {
        reportFailure("A school's invitation wasn't emailed", { error, key: "schoolInvitation" });
      }

      return error ? name : null;
    }),
  );

  const unsent = results.filter((name) => name !== null);
  return { data: { sent: results.length - unsent.length, unsent }, status: "ready" };
}
