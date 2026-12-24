import { type PrintedCertificate } from "@zoonk/ai/tasks/teams/read-certificate-photo";
import { findDateOrder } from "../joining/list/read-people";
import { readPrintedDay } from "./_utils/printed-day";
import { isSameName } from "./_utils/same-name";
import { keepTrueDays } from "./_utils/true-days";

export type CertificateReading = {
  otherName: string | null;
  said: {
    doneOn: string | null;
    givenBy: string | null;
    title: string | null;
    validUntil: string | null;
  };
  subject: PrintedCertificate["subject"];
};

/**
 * The model only copied the words: which day they are, whether that day can be true and whose name it is are
 * never its answer.
 */
export function toCertificateReading(
  { doneOn, givenBy, person, subject, title, validUntil }: PrintedCertificate,
  { country, name, today }: { country: string; name: string; today: string },
): CertificateReading {
  const order = findDateOrder([doneOn, validUntil], country);

  const printed = {
    doneOn: readPrintedDay(doneOn, order),
    validUntil: readPrintedDay(validUntil, order),
  };

  return {
    otherName: person && !isSameName(person, name) ? person : null,
    said: { ...keepTrueDays(printed, today), givenBy, title },
    subject,
  };
}
