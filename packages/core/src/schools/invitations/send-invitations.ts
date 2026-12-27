import "server-only";
import { type Inviter, sendSchoolInvitation } from "@zoonk/auth/school-emails";
import { matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { workInSchool } from "../access/work-in-school";
import { type Invited } from "./make-invitations";

/** After the `#`, so the address book of no server ever holds what opens it. */
export function getInvitationUrl({ app, link }: { app: string; link: string }): string {
  const url = new URL("/join", app);
  url.hash = link;
  return url.toString();
}

/** Whose email went, apart from how long their code opens: one that failed is sent again, and one that didn't isn't. */
async function keepSent(schoolId: string, personIds: readonly string[]): Promise<void> {
  if (personIds.length > 0) {
    await workInSchool(schoolId, ({ db }) =>
      db
        .update(tables.schoolKeys)
        .set({ emailedAt: new Date() })
        .where(
          matching.schoolKeys({
            kind: "invitation",
            personId: { in: [...personIds] },
            stoppedAt: { isNull: true },
            usedAt: { isNull: true },
          }),
        ),
    );
  }
}

/**
 * Emails each person their own invitation, and answers with the names whose didn't go. The codes stay as they
 * are, so asking again sends the same ones.
 */
export async function sendInvitations({
  app,
  by,
  emails,
  invited,
  language,
  school,
  schoolId,
}: {
  /** The address of the schools app. */
  app: string;
  /** Who invites them, as their account says. */
  by: Inviter;
  /** By person. */
  emails: ReadonlyMap<string, string>;
  invited: readonly Invited[];
  /** The reader's own language, or the inviter's when it's left out. */
  language?: string;
  school: string;
  schoolId: string;
}): Promise<{ sent: number; unsent: string[] }> {
  const results = await Promise.all(
    invited.map(async ({ link, name, personId }) => {
      const { error } = await safeAsync(() =>
        sendSchoolInvitation({
          by,
          email: emails.get(personId) ?? "",
          language,
          school,
          url: getInvitationUrl({ app, link }),
        }),
      );

      if (error) {
        reportFailure("A school's invitation wasn't emailed", { error, key: "schoolInvitation" });
      }

      return { isSent: !error, name, personId };
    }),
  );

  await keepSent(
    schoolId,
    results.flatMap(({ isSent, personId }) => (isSent ? [personId] : [])),
  );

  const unsent = results.flatMap(({ isSent, name }) => (isSent ? [] : [name]));
  return { sent: results.length - unsent.length, unsent };
}
