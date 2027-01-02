import "server-only";
import { type TeamsProof, db, foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { io } from "next/cache";
import { normalizeCertificateCode } from "../../certificates/certificate-contract";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import {
  type PrintedField,
  getCertificateFields,
  isSignedOnPaper,
  listMissingFields,
} from "../../requirements/certificate-fields";
import { type LawCard } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { type SystemDb, everyCompanyDb, systemDb } from "../access/system-db";
import { PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { getCompanyDay } from "../required/_utils/today";
import { companyPartSchema } from "../required/company-part";
import { toPlace } from "../required/law-reader";
import { readKeptLaw } from "../work/_utils/kept-law";

type Company = { color: string | null; logo: string | null; name: string };

export type Certificate = {
  code: string;
  company: Company;
  doneOn: string;
  fields: PrintedField[];
  isCurrent: boolean;
  isOnPaper: boolean;
  jobTitle: string | null;
  language: string | null;
  /** The law it was for, by the name its own page has there. */
  law: string | null;
  minutes: number | null;
  /** What its law wants on it and nobody said. */
  missing: PrintedField[];
  name: string;
  passed: boolean;
  /** Its course's. */
  picture: LessonIcon | null;
  replacedBy: string | null;
  source: "here" | "inPerson";
  taught: { at: string | null; by: string | null; qualification: string | null };
  technicalLead: { name: string; qualification: string } | null;
  title: string;
  topics: Record<string, string>[];
  validUntil: string | null;
  version: number | null;
};

/** Of a course of the company's own. */
const NO_LAW = { law: null, name: {}, place: null, taught: [] };

/**
 * As it was recorded, or as the card of that day says the same name in the reader's language. Never from the course,
 * which its company can rename after.
 */
function readTitle(
  title: string,
  { language, name }: { language: string | null; name: Record<string, string> },
): string {
  return (language && Object.values(name).includes(title) && name[language]) || title;
}

function readTaught({
  taughtAt: at,
  taughtBy: by,
  taughtQualification: qualification,
}: TeamsProof) {
  return { at, by, qualification };
}

/** Of lessons on a screen, whoever answers for them is who taught them. */
function readTeacher(taught: Certificate["taught"], lead: Certificate["technicalLead"]) {
  return taught.by || !lead
    ? taught
    : { ...taught, by: lead.name, qualification: lead.qualification };
}

async function readCoursePicture(client: SystemDb, { trainingId }: TeamsProof) {
  const training = trainingId
    ? await client.query.teamsTrainings.findFirst({
        columns: PICTURED_TRAINING,
        where: { id: trainingId },
      })
    : null;

  const pictureOf = await readPictures([training]);
  return pictureOf(training);
}

/**
 * For anybody who types the code, for as long as the record is kept. It says what the paper says and whether
 * it's still good: never how somebody signed in, nor anything about who else has one. What was only told to
 * us, from another school or before Zoonk, has no certificate of ours. `language` is the reader's, which a
 * law's course is named in where its card has it.
 */
export async function readCertificate(
  typed: string,
  language: string | null = null,
): Promise<Certificate | null> {
  await io();
  const code = normalizeCertificateCode(typed);
  const proof = code && (await everyCompanyDb(db).query.teamsProofs.findFirst({ where: { code } }));

  if (!proof || (proof.source !== "here" && proof.source !== "inPerson")) {
    return null;
  }

  const { organizationId, source } = proof;
  const client = systemDb(db, organizationId);

  const [company, organization, text, correction, picture] = await Promise.all([
    client.query.teamsCompanies.findFirst().then(foundRow),
    db.query.organizations
      .findFirst({ columns: { logo: true, name: true }, where: { id: organizationId } })
      .then(foundRow),
    proof.cardHash
      ? client.query.teamsTexts.findFirst({ where: { hash: proof.cardHash, kind: "card" } })
      : null,
    client.query.teamsProofs.findFirst({
      columns: { code: true },
      where: { correctsId: proof.id },
    }),
    readCoursePicture(client, proof),
  ]);

  const card: LawCard | null = proof.cardId ? findLawCard(proof.cardId) : null;
  const { law, name, place, taught } = readKeptLaw(text?.words) ?? NO_LAW;
  const reader = { place: place ?? toPlace(company) };
  const isGood = !proof.validUntil || proof.validUntil >= getCompanyDay(company, new Date());

  const fields = getCertificateFields(card, reader);
  const lead = companyPartSchema.safeParse(proof.lawFields).data?.technicalLead ?? null;
  const { jobTitle, plannedMinutes: minutes } = proof;
  const said = readTaught(proof);

  return {
    code: proof.code,
    company: { color: company.color, ...organization },
    doneOn: toIsoDay(proof.doneOn),
    fields,
    isCurrent: isGood && !correction,
    isOnPaper: isSignedOnPaper(card, reader),
    jobTitle,
    language: proof.language,
    law: law?.name ?? null,
    minutes,
    missing: listMissingFields(fields, { jobTitle, minutes, taught: readTeacher(said, lead) }),
    name: proof.personName,
    passed: proof.result === "passed",
    picture,
    replacedBy: correction?.code ?? null,
    source,
    taught: said,
    technicalLead: lead,
    title: readTitle(proof.title, { language, name }),
    topics: taught,
    validUntil: proof.validUntil && toIsoDay(proof.validUntil),
    version: proof.trainingVersion,
  };
}
