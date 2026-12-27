import { formatPrice } from "@zoonk/utils/currency";
import { emailCode, emailNote, sendLetter, sendStyledEmail } from "./email-parts";
import { getRequestTranslation, getTranslation } from "./translations/get-translations";

/** Who hears about a school, in their language, and the page it's about. */
type ToSchool = { email: string; language: string; school: string; url: string };

const LONGEST_NAME = 60;
const letters = new Intl.Segmenter();

/** A name its owner typed. */
function shortenName(name: string): string {
  const [end] = [...letters.segment(name)].slice(LONGEST_NAME);
  return end ? `${name.slice(0, end.index)}…` : name;
}

/** To whoever decides who works at a school, from someone who says they do. Replies go to that person. */
export async function sendSchoolJoinRequest({
  email,
  person,
  personEmail,
  school,
  url,
}: Omit<ToSchool, "language"> & { person: string; personEmail: string }): Promise<void> {
  const t = await getRequestTranslation();

  await sendLetter({
    action: { label: t.schoolJoinAction, url },
    email,
    intro: t.schoolJoinIntro,
    note: t.schoolJoinIgnore,
    replyTo: personEmail,
    subject: t.schoolJoinSubject,
    values: { email: personEmail, person: shortenName(person), school },
  });
}

/** In the inviter's language, since the person invited may have no account yet, unless the caller knows theirs. */
export async function sendSchoolInvitation({
  email,
  language,
  person,
  school,
  url,
}: Omit<ToSchool, "language"> & { language?: string; person: string }): Promise<void> {
  const t = await (language ? getTranslation(language) : getRequestTranslation());

  await sendLetter({
    action: { label: t.schoolInvitationAction, url },
    email,
    intro: t.schoolInvitationIntro,
    note: t.schoolInvitationExpiry,
    subject: t.schoolInvitationSubject,
    values: { person, school },
  });
}

/** To whoever leads a school, from a town that says it's one of its own. */
export async function sendSchoolTownAsk({
  email,
  language,
  person,
  school,
  town,
  url,
}: ToSchool & { person: string; town: string }): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolTownAskAction, url },
    email,
    intro: t.schoolTownAskIntro,
    note: t.schoolTownAskNote,
    subject: t.schoolTownAskSubject,
    values: { person: shortenName(person), school, town },
  });
}

/** To a town's office, with who said yes for the school: only the office knows if that's who runs it. */
export async function sendSchoolTownJoined({
  email,
  language,
  person,
  personEmail,
  school,
  url,
}: ToSchool & { person: string; personEmail: string }): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolTownJoinedAction, url },
    email,
    intro: t.schoolTownJoinedIntro,
    note: t.schoolTownJoinedNote,
    subject: t.schoolTownJoinedSubject,
    values: { email: personEmail, person: shortenName(person), school },
  });
}

/** To the other of the two, once a school or its town ended it. */
export async function sendSchoolTownEnded({
  email,
  language,
  school,
  town,
  url,
}: ToSchool & { town: string }): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolTownEndedAction, url },
    email,
    intro: t.schoolTownEndedIntro,
    subject: t.schoolTownEndedSubject,
    values: { school, town },
  });
}

/** To a student whose school wrote this address as their own, with the page they log in on. */
export async function sendSchoolWayIn({ email, language, school, url }: ToSchool): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolWayInAction, url },
    email,
    intro: t.schoolWayInIntro,
    subject: t.schoolWayInSubject,
    values: { school },
  });
}

/** To whoever accepted to answer for a school's records, once our team checked it's them. */
export async function sendSchoolConfirmed({
  email,
  language,
  school,
  url,
}: ToSchool): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolConfirmedAction, url },
    email,
    intro: t.schoolConfirmedIntro,
    subject: t.schoolConfirmedSubject,
    values: { school },
  });
}

/** Before someone who is already signed in opens or changes what few people may. */
export async function sendSecondStepCode({
  code,
  email,
}: {
  code: string;
  email: string;
}): Promise<void> {
  const t = await getRequestTranslation();

  await sendStyledEmail({
    parts: [emailCode(t.schoolCodeIntro, code), emailNote(t.schoolCodeDisclaimer)],
    subject: t.schoolCodeSubject.replace("{code}", () => code),
    to: email,
  });
}

function toDay(date: Date, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" }).format(date);
}

/** Before a school's trial ends and its card pays for the first time, with what that would be today. */
export async function sendSchoolFirstPayment({
  amount,
  currency,
  email,
  language,
  on,
  school,
  students,
  url,
}: ToSchool & {
  /** In the currency's smallest unit. */
  amount: number;
  currency: string;
  on: Date;
  students: number;
}): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolBillAction, url },
    email,
    intro: t.schoolFirstPaymentIntro,
    note: t.schoolFirstPaymentCount,
    subject: t.schoolFirstPaymentSubject,
    values: {
      amount: formatPrice(amount, currency, language),
      day: toDay(on, language),
      school,
      students: new Intl.NumberFormat(language).format(students),
    },
  });
}

/** A week before a school's trial ends with no plan picked, with what each one would cost today. */
export async function sendSchoolTrialEnding({
  email,
  language,
  on,
  prices,
  school,
  students,
  url,
}: ToSchool & {
  /** The last day of the trial. */
  on: Date;
  /** A month of each plan, in the currency's smallest unit. */
  prices: { currency: string; school: number; schoolAndLessons: number };
  students: number;
}): Promise<void> {
  const t = await getTranslation(language);
  const { currency } = prices;

  await sendLetter({
    action: { label: t.schoolTrialEndingAction, url },
    email,
    intro: `${t.schoolTrialEndingPrices} ${t.schoolTrialEndingIntro}`,
    note: t.schoolTrialEndingNote,
    subject: t.schoolTrialEndingSubject,
    values: {
      all: formatPrice(prices.schoolAndLessons, currency, language),
      day: toDay(on, language),
      only: formatPrice(prices.school, currency, language),
      school,
      students: new Intl.NumberFormat(language).format(students),
    },
  });
}

/** Once for each bill that wasn't paid when it came. */
export async function sendSchoolPaymentFailed({
  email,
  language,
  school,
  url,
}: ToSchool): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolBillAction, url },
    email,
    intro: t.schoolPaymentFailedIntro,
    subject: t.schoolPaymentFailedSubject,
    values: { school },
  });
}

/** The last word before a school's records go. */
export async function sendSchoolDeletionNotice({
  email,
  language,
  on,
  school,
  url,
}: ToSchool & { on: Date }): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    action: { label: t.schoolDeletionAction, url },
    email,
    intro: t.schoolDeletionIntro,
    subject: t.schoolDeletionSubject,
    values: { day: toDay(on, language), school },
  });
}

/** The certificate of a school's deletion. It's the only copy, so it says everything by itself. */
export async function sendSchoolDeleted({
  email,
  language,
  on,
  people,
  school,
  schoolId,
}: Omit<ToSchool, "url"> & { on: Date; people: number; schoolId: string }): Promise<void> {
  const t = await getTranslation(language);

  await sendLetter({
    email,
    intro: t.schoolDeletedBody,
    note: t.schoolDeletedCode.replace("{code}", () => schoolId),
    subject: t.schoolDeletedSubject,
    values: {
      day: toDay(on, language),
      people: new Intl.NumberFormat(language).format(people),
      school,
    },
  });
}
