import { emailCode, emailNote, sendLetter, sendStyledEmail } from "./email-parts";
import { showTyped } from "./school-emails";
import { getRequestTranslation, getTranslation } from "./translations/get-translations";

/** To the address a teacher says they have at their school, which only its owner can read. */
export async function sendTeacherAddressCode({
  code,
  email,
}: {
  code: string;
  email: string;
}): Promise<void> {
  const t = await getRequestTranslation();

  await sendStyledEmail({
    parts: [emailCode(t.teacherAddressCodeIntro, code), emailNote(t.teacherAddressCodeDisclaimer)],
    subject: t.teacherAddressCodeSubject.replace("{code}", () => code),
    to: email,
  });
}

/**
 * To the colleague a teacher alone named. They may never have heard of either, so it says who, with the address that
 * teacher proved, and nothing else that was typed can become a link.
 */
export async function sendColleagueAsk({
  by,
  email,
  language,
  school,
  url,
}: {
  by: { email: string; name: string };
  email: string;
  language: string;
  school: string;
  url: string;
}): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.teacherColleagueAction, url },
    email,
    intro: t.teacherColleagueIntro,
    note: t.teacherColleagueNote,
    subject: t.teacherColleagueSubject,
    values: { email: by.email, person: showTyped(by.name), school: showTyped(school) },
  });
}

/** To a teacher alone, once our team let their students in. */
export async function sendTeacherLetIn({
  email,
  language,
  url,
}: {
  email: string;
  language: string;
  url: string;
}): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.teacherLetInAction, url },
    email,
    intro: t.teacherLetInIntro,
    subject: t.teacherLetInSubject,
    values: {},
  });
}
