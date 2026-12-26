import { describe, expect, it } from "vitest";
import { type LawCard } from "../../requirements/requirement-contract";
import { lawCards } from "../../requirements/requirements";
import { listMissingNeeds } from "./company-part";

const ALONE = {
  answererId: "somebody",
  companyFacts: null,
  otherAnswererId: null,
  policyHash: null,
};

function listWantedFirst({ before }: LawCard) {
  return before.flatMap((clause) => (clause.kind === "says" ? (clause.need ?? []) : []));
}

describe(listMissingNeeds, () => {
  it.each(lawCards)(
    "lets a company of one give $id once it has what the law wants first",
    (card) => {
      expect(listMissingNeeds(card, ALONE)).toStrictEqual(listWantedFirst(card));
    },
  );

  it("asks for a paper first only where a law wants it with the training", () => {
    const first = lawCards.flatMap((card) =>
      listWantedFirst(card).map((need) => `${card.id}: ${need}`),
    );

    expect(first.filter((need) => !need.endsWith(": technicalLead"))).toStrictEqual([
      "es-lgbti-equality: policy",
      "us-harassment-new-york: policy",
      "us-work-violence-california: emergencyPlan",
    ]);
  });
});
