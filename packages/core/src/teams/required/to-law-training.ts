import { type TeamsTraining } from "@zoonk/db";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { type LawCard } from "../../requirements/requirement-contract";
import { hasLessons } from "../../requirements/requirements";
import { getMark } from "./_utils/get-mark";
import { listMissingNeeds } from "./company-part";
import { type OurTraining } from "./our-trainings";

type Said = Parameters<typeof listMissingNeeds>[1];

const NOTHING_SAID: Said = {
  answererId: null,
  companyFacts: null,
  otherAnswererId: null,
  policyHash: null,
};

function toLocale(language: string | undefined): SupportedLocale {
  return SUPPORTED_LOCALES.find((locale) => locale === language) ?? "en";
}

export function toLawState(card: LawCard, said: Said): "draft" | "ready" {
  return listMissingNeeds(card, said).length === 0 ? "ready" : "draft";
}

/** A company's row for a law's course it takes as we wrote it. */
export function toLawTraining(
  card: LawCard,
  {
    company,
    ours,
    said = NOTHING_SAID,
  }: { company: { languages: readonly string[] }; ours?: OurTraining; said?: Said },
) {
  return {
    cardId: card.id,
    lawSchedule: null,
    mark: ours?.mark ?? (hasLessons(card) ? getMark(card) : null),
    state: toLawState(card, said),
    title: card.name[toLocale(company.languages[0])] ?? card.name.en,
    version: ours?.version ?? 1,
  } satisfies Partial<TeamsTraining>;
}
