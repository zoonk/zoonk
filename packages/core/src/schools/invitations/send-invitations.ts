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
  page = "/join",
}: {
  app: string;
  /** Where it's sent, when it's sent. One that's printed proves nobody's mailbox. */
  email?: string;
  language: string;
  link: string;
  /** What the link opens. A colleague of a teacher alone answers on a page of their own. */
  page?: "/colleague" | "/join";
}): string {
  const locale = getContentLocale(language);
  const url = new URL(locale ? `/${locale}${page}` : page, app);
  url.hash = email ? `${link}.${signMailbox({ email, link })}` : link;
  return url.toString();
}

/** Each was claimed before it went. One that didn't go is still to send. */
async function giveBack(schoolId: string, personIds: readonly string[]): Promise<void> {
  if (personIds.length > 0) {
    await workInSchool(schoolId, ({ db }) =>
      db
        .update(tables.schoolKeys)
        .set({ emailedAt: null })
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
type Letter = { email: string; language: string } & Pick<
  Invited,
  "isOnItsWay" | "link" | "name" | "personId"
>;

/**
 * Sends each person their own invitation, and answers with the names whose didn't go. The codes stay as they
 * are, so asking again sends the same ones.
 */
export async function sendLetters({
  app,
  letters,
  page,
  schoolId,
  send,
}: {
  /** The address of the schools app. */
  app: string;
  letters: readonly Letter[];
  page?: Parameters<typeof getInvitationUrl>[0]["page"];
  schoolId: string;
  send: (letter: Letter & { url: string }) => Promise<void>;
}): Promise<{ sent: number; unsent: string[] }> {
  const results = await Promise.all(
    letters.map(async (letter) => {
      const { isOnItsWay, name, personId } = letter;

      if (isOnItsWay) {
        return { isSent: true, name, personId };
      }

      const { error } = await safeAsync(() =>
        send({ ...letter, url: getInvitationUrl({ app, page, ...letter }) }),
      );

      if (error) {
        reportFailure("A school's invitation wasn't emailed", { error, key: "schoolInvitation" });
      }

      return { isSent: !error, name, personId };
    }),
  );

  const failed = results.filter(({ isSent }) => !isSent);

  await giveBack(
    schoolId,
    failed.map(({ personId }) => personId),
  );

  return { sent: results.length - failed.length, unsent: failed.map(({ name }) => name) };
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
    letters: invited.map((one) => ({ ...one, email: emails.get(one.personId) ?? "", language })),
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
