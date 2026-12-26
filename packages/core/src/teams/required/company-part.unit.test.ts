import { describe, expect, it } from "vitest";
import { lawCards } from "../../requirements/requirements";
import { listMissingNeeds } from "./company-part";

const ALONE = {
  answererId: "somebody",
  companyFacts: null,
  otherAnswererId: null,
  policyHash: null,
};

describe(listMissingNeeds, () => {
  it.each(lawCards)(
    "lets a company of one give $id once it has what the law wants first",
    (card) => {
      const wantedFirst = card.needs.filter((need) => need.wantedFirst).map(({ id }) => id);

      expect(listMissingNeeds(card, ALONE)).toStrictEqual(wantedFirst);
    },
  );

  it("asks for a paper first only where a law wants it with the training", () => {
    const first = lawCards.flatMap(({ id, needs }) =>
      needs.flatMap((need) => (need.wantedFirst ? [`${id}: ${need.id}`] : [])),
    );

    expect(first.filter((need) => !need.endsWith(": technicalLead"))).toStrictEqual([
      "us-harassment-new-york: policy",
      "us-work-violence-california: emergencyPlan",
    ]);
  });
});
