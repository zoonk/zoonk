import "server-only";
import { type Inviter, sendSchoolInvitation } from "@zoonk/auth/school-emails";
import { matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getContentLocale } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { workInSchool } from "../access/work-in-school";
import { signMailbox } from "../keys/derive-key";
import { type Invited } from "./make-invitations";

/**
 * After the `#`, so the address book of no server ever holds what opens it. The page is in the language the
 * invitation is written in, whatever the browser's own.
 */
export function getInvitationUrl({
  app,
  email,
  language,
  link,
}: {
  app: string;
  /** Where it's sent, when it's sent. One that's printed proves nobody's mailbox. */
  email?: string;
  language: string;
  link: string;
}): string {
  const locale = getContentLocale(language);
  const url = new URL(locale ? `/${locale}/join` : "/join", app);
  url.hash = email ? `${link}.${signMailbox({ email, link })}` : link;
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

/** One invitation on its way: whom it's for, and the letter's address, language and link. */
type Letter = { email: string; language: string; link: string; name: string; personId: string };

/**
 * Sends each person their own invitation, and answers with the names whose didn't go. The codes stay as they
 * are, so asking again sends the same ones.
 */
export async function sendLetters({
  app,
  letters,
  schoolId,
  send,
}: {
  /** The address of the schools app. */
  app: string;
  letters: readonly Letter[];
  schoolId: string;
  send: (letter: Letter & { url: string }) => Promise<void>;
}): Promise<{ sent: number; unsent: string[] }> {
  const results = await Promise.all(
    letters.map(async (letter) => {
      const { name, personId } = letter;

      const { error } = await safeAsync(() =>
        send({ ...letter, url: getInvitationUrl({ app, ...letter }) }),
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

/** Emails each of the staff their invitation. */
export function sendInvitations({
  app,
  by,
  emails,
  invited,
  language,
  school,
  schoolId,
}: {
  app: string;
  /** Who invites them, as their account says. */
  by: Inviter;
  /** By person. */
  emails: ReadonlyMap<string, string>;
  invited: readonly Invited[];
  /** What the school writes in. */
  language: string;
  school: string;
  schoolId: string;
}): Promise<{ sent: number; unsent: string[] }> {
  return sendLetters({
    app,
    letters: invited.map(({ link, name, personId }) => ({
      email: emails.get(personId) ?? "",
      language,
      link,
      name,
      personId,
    })),
    schoolId,
    send: ({ email, url }) =>
      sendSchoolInvitation({
        by,
        email,
        // The inviter's own, for a school that writes in one we don't.
        language: getContentLocale(language) ?? undefined,
        school,
        url,
      }),
  });
}
