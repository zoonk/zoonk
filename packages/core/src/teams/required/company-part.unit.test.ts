import { describe, expect, it } from "vitest";
import { type LawCard } from "../../requirements/requirement-contract";
import { lawCards } from "../../requirements/requirements";
import { listLate, listMissingNeeds } from "./company-part";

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
    "lets a company of one give $id with no paper of its own, once it says who signs the certificates",
    (card) => {
      const wanted = listWantedFirst(card);

      expect(listMissingNeeds(card, ALONE)).toStrictEqual(
        wanted.filter((need) => need === "technicalLead"),
      );

      expect(listLate(card, ALONE)).toStrictEqual(wanted);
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
