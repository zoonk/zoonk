import { sendLetter } from "./email-parts";
import { showTyped } from "./school-emails";
import { getTranslation } from "./translations/get-translations";

type ToTeam = { email: string; language: string; school: string; url: string };

// One line and one button. What it's about waits behind the sign-in: an inbox may be open on a shared screen.

type ToHelper = ToTeam & {
  /** The teacher whose students they are, where no school is behind them. */
  teacher: { isThem: boolean; name: string } | null;
};

/** To whoever a school or a teacher alone named to answer when a student needs a person. It names no student. */
export async function sendSchoolAsk({
  email,
  language,
  school,
  teacher,
  url,
}: ToHelper): Promise<void> {
  const t = await getTranslation(language);
  const introAlone = teacher?.isThem ? t.teacherAskOwnIntro : t.teacherAskIntro;

  await sendLetter({
    action: { label: t.schoolAskAction, url },
    email,
    intro: teacher ? introAlone : t.schoolAskIntro,
    subject: t.schoolAskSubject,
    values: { person: teacher ? showTyped(teacher.name) : "", school },
  });
}

/** To the office, when nobody knows where a child is. It names no student either. */
export async function sendSchoolAlarm({ email, language, school, url }: ToTeam): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolAlarmAction, url },
    email,
    intro: t.schoolAlarmIntro,
    subject: t.schoolAlarmSubject,
    values: { school },
  });
}

/** To the office, once, when a family wrote about a child who isn't at school and somebody has to read it. */
export async function sendSchoolWords({ email, language, school, url }: ToTeam): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolWordsAction, url },
    email,
    intro: t.schoolWordsIntro,
    subject: t.schoolWordsSubject,
    values: { school },
  });
}

/** To somebody at school whom a family wrote to and who didn't open it, when whoever leads asks them to. */
export async function sendSchoolReminder({ email, language, school, url }: ToTeam): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolReminderAction, url },
    email,
    intro: t.schoolReminderIntro,
    subject: t.schoolReminderSubject,
    values: { school },
  });
}
