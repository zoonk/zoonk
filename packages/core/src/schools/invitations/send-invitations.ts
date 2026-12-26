import "server-only";
import { sendSchoolInvitation } from "@zoonk/auth/school-emails";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type Invited } from "./make-invitations";

/** After the `#`, so the address book of no server ever holds what opens it. */
export function getInvitationUrl({ app, link }: { app: string; link: string }): string {
  const url = new URL("/join", app);
  url.hash = link;
  return url.toString();
}

/**
 * Emails each person their own invitation, and answers with the names whose didn't go. The codes stay as they
 * are, so asking again sends the same ones.
 */
export async function sendInvitations({
  app,
  emails,
  invited,
  language,
  school,
}: {
  /** The address of the schools app. */
  app: string;
  /** By person. */
  emails: ReadonlyMap<string, string>;
  invited: readonly Invited[];
  /** The reader's own language, or the inviter's when it's left out. */
  language?: string;
  school: string;
}): Promise<{ sent: number; unsent: string[] }> {
  const results = await Promise.all(
    invited.map(async ({ link, name, personId }) => {
      const { error } = await safeAsync(() =>
        sendSchoolInvitation({
          email: emails.get(personId) ?? "",
          language,
          person: name,
          school,
          url: getInvitationUrl({ app, link }),
        }),
      );

      if (error) {
        reportFailure("A school's invitation wasn't emailed", { error, key: "schoolInvitation" });
      }

      return error ? name : null;
    }),
  );

  const unsent = results.filter((name) => name !== null);
  return { sent: results.length - unsent.length, unsent };
}
