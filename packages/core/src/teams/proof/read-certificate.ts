import "server-only";
import { db, foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { io } from "next/cache";
import { z } from "zod";
import { normalizeCertificateCode } from "../../certificates/certificate-contract";
import {
  type PrintedField,
  getCertificateFields,
  isSignedOnPaper,
} from "../../requirements/certificate-fields";
import { type LawCard } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { getCompanyDay } from "../required/_utils/today";
import { companyPartSchema } from "../required/company-part";
import { toPlace, toReader } from "../required/law-reader";

type Company = { color: string | null; logo: string | null; name: string };

export type Certificate = {
  cardId: string | null;
  code: string;
  company: Company;
  doneOn: string;
  fields: PrintedField[];
  isCurrent: boolean;
  isOnPaper: boolean;
  language: string | null;
  minutes: number | null;
  name: string;
  passed: boolean;
  replacedBy: string | null;
  source: "here" | "inPerson";
  taught: { at: string | null; by: string | null };
  technicalLead: { name: string; qualification: string } | null;
  title: string;
  topics: Record<string, string>[];
  validUntil: string | null;
  version: number | null;
};

const topicsSchema = z.object({
  asks: z.array(z.object({ by: z.string(), words: z.record(z.string(), z.string()) })),
});

/** The card as it was the day of the proof, never as it is now. */
function readTopics(words: string | undefined): Record<string, string>[] {
  const card = words ? topicsSchema.safeParse(JSON.parse(words)) : null;

  return card?.success
    ? card.data.asks.filter(({ by }) => by !== "company").map((ask) => ask.words)
    : [];
}

const nameSchema = z.object({ name: z.record(z.string(), z.string()) });

/**
 * As it was recorded, or as the card of that day says the same name in the reader's language. Never from the course,
 * which its company can rename after.
 */
function readTitle(
  title: string,
  { language, words }: { language: string | null; words: string | undefined },
): string {
  const { name = {} } = (words && nameSchema.safeParse(JSON.parse(words)).data) || {};
  return (language && Object.values(name).includes(title) && name[language]) || title;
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

  const [company, organization, text, correction] = await Promise.all([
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
  ]);

  const card: LawCard | null = proof.cardId ? findLawCard(proof.cardId) : null;
  const reader = card ? toReader(company, { card, training: null }) : { place: toPlace(company) };
  const isGood = !proof.validUntil || proof.validUntil >= getCompanyDay(company, new Date());

  return {
    cardId: proof.cardId,
    code: proof.code,
    company: { color: company.color, ...organization },
    doneOn: toIsoDay(proof.doneOn),
    fields: getCertificateFields(card, reader),
    isCurrent: isGood && !correction,
    isOnPaper: isSignedOnPaper(card, reader),
    language: proof.language,
    minutes: proof.plannedMinutes,
    name: proof.personName,
    passed: proof.result === "passed",
    replacedBy: correction?.code ?? null,
    source,
    taught: { at: proof.taughtAt, by: proof.taughtBy },
    technicalLead: companyPartSchema.safeParse(proof.lawFields).data?.technicalLead ?? null,
    title: readTitle(proof.title, { language, words: text?.words }),
    topics: readTopics(text?.words),
    validUntil: proof.validUntil && toIsoDay(proof.validUntil),
    version: proof.trainingVersion,
  };
}
