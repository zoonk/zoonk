import "server-only";
import { prisma } from "@zoonk/db";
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
import { getCompanyDay, toIsoDay } from "../required/_utils/today";
import { companyPartSchema } from "../required/company-part";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";

type Company = { color: string | null; logo: string | null; name: string };

export type Certificate = {
  cardId: string | null;
  code: string;
  company: Company;
  doneOn: string;
  fields: PrintedField[];
  /** Its day passed, or a newer one took its place. Both can be true of a certificate that was real. */
  isCurrent: boolean;
  isOnPaper: boolean;
  language: string | null;
  minutes: number | null;
  name: string;
  passed: boolean;
  /** The code of the record that corrects this one. */
  replacedBy: string | null;
  source: "here" | "inPerson";
  taught: { at: string | null; by: string | null };
  technicalLead: { name: string; qualification: string } | null;
  title: string;
  /** What the training had to teach, as its card said that day. */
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

/**
 * The certificate behind a printed code, for anybody who types it, for as long as the record is kept. It says what
 * the paper says and whether it's still good: never how somebody signed in, nor anything about who else has one.
 * What was only told to us, from another school or before Zoonk, has no certificate of ours.
 */
export async function readCertificate(typed: string): Promise<Certificate | null> {
  await io();
  const code = normalizeCertificateCode(typed);
  const proof = code && (await everyCompanyDb(prisma).teamsProof.findFirst({ where: { code } }));

  if (!proof || (proof.source !== "here" && proof.source !== "inPerson")) {
    return null;
  }

  const { organizationId, source } = proof;
  const db = systemDb(prisma, organizationId);

  const [company, organization, text, correction] = await Promise.all([
    readPlacedCompany(db),
    prisma.organization.findUniqueOrThrow({
      select: { logo: true, name: true },
      where: { id: organizationId },
    }),
    proof.cardHash
      ? db.teamsText.findFirst({ where: { hash: proof.cardHash, kind: "card" } })
      : null,
    db.teamsProof.findFirst({ select: { code: true }, where: { correctsId: proof.id } }),
  ]);

  const card: LawCard | null = proof.cardId ? findLawCard(proof.cardId) : null;
  const facts = toRequirementFacts(company);
  const isGood = !proof.validUntil || proof.validUntil >= getCompanyDay(company, new Date());

  return {
    cardId: proof.cardId,
    code: proof.code,
    company: { color: company.color, ...organization },
    doneOn: toIsoDay(proof.doneOn),
    fields: getCertificateFields(card, facts),
    isCurrent: isGood && !correction,
    isOnPaper: isSignedOnPaper(card, facts),
    language: proof.language,
    minutes: proof.plannedMinutes,
    name: proof.personName,
    passed: proof.result === "passed",
    replacedBy: correction?.code ?? null,
    source,
    taught: { at: proof.taughtAt, by: proof.taughtBy },
    technicalLead: companyPartSchema.safeParse(proof.lawFields).data?.technicalLead ?? null,
    title: proof.title,
    topics: readTopics(text?.words),
    validUntil: proof.validUntil && toIsoDay(proof.validUntil),
    version: proof.trainingVersion,
  };
}
