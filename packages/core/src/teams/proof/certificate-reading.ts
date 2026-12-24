import { type PrintedCertificate } from "@zoonk/ai/tasks/teams/read-certificate-photo";
import { findDateOrder } from "../joining/list/read-people";
import { readPrintedDay } from "./_utils/printed-day";
import { isSameName } from "./_utils/same-name";

export type CertificateReading = {
  /** The name on the paper, when it isn't theirs: they're asked before it goes anywhere. */
  otherName: string | null;
  /** Null wherever the paper doesn't say it plainly. */
  said: {
    doneOn: string | null;
    givenBy: string | null;
    title: string | null;
    validUntil: string | null;
  };
  subject: PrintedCertificate["subject"];
};

/**
 * What code makes of the words on the paper. The model only copied them: which day they are, whether that day can
 * be true and whose name it is are never its answer.
 */
export function toCertificateReading(
  { doneOn, givenBy, person, subject, title, validUntil }: PrintedCertificate,
  { country, name, today }: { country: string; name: string; today: string },
): CertificateReading {
  const order = findDateOrder([doneOn, validUntil], country);
  const from = readPrintedDay(doneOn, order);
  const until = readPrintedDay(validUntil, order);

  return {
    otherName: person && !isSameName(person, name) ? person : null,
    said: {
      doneOn: from && from <= today ? from : null,
      givenBy,
      title,
      validUntil: until && (!from || until >= from) ? until : null,
    },
    subject,
  };
}
