import { describe, expect, it } from "vitest";
import { READY_SITUATIONS, getReadyPage } from "../../practice/ready/ready-situations";
import { type VisitorPlace, findPickedState, matchNeed } from "./match-need";

const NEW_YORK = { country: "US", region: "NY" };
const BRAZIL = { country: "BR", region: "MG" };

const law = (cardId: string) => ({ cardId, kind: "law" });
const practice = (readyId: string) => ({ kind: "practice", readyId });

type Asked = [need: string, place: VisitorPlace, opens: object | null];

describe(matchNeed, () => {
  it.each<Asked>([
    ["calm angry customers", NEW_YORK, practice("sofa-arrived-torn")],
    ["say no to a refund", NEW_YORK, practice("refund-after-45-days")],
    ["give hard feedback", NEW_YORK, practice("hard-feedback")],
    ["stop harassment", NEW_YORK, law("us-harassment-new-york")],
    ["harassment training", { country: "US" }, law("us-harassment-other-states")],
    ["spot phishing emails", { country: "FR" }, law("eu-phishing")],
    ["fire safety", { country: "GB" }, law("gb-fire")],
  ])("opens what's ready for “%s”", (need, place, opens) => {
    expect(matchNeed({ locale: "en", need, place })).toStrictEqual(opens);
  });

  it.each(READY_SITUATIONS.map((ready) => [ready.id, getReadyPage(ready, "en").page.title]))(
    "opens %s for whoever pressed that person on the site",
    (readyId, need) => {
      expect(matchNeed({ locale: "en", need, place: NEW_YORK })).toStrictEqual(practice(readyId));
    },
  );

  it.each<Asked>([
    ["atender cliente bravo", BRAZIL, practice("sofa-arrived-torn")],
    ["falar de preço sem perder a venda", BRAZIL, practice("too-expensive")],
    ["prevenir assédio", BRAZIL, law("br-harassment")],
    ["cuidar dos dados de quem é paciente", BRAZIL, law("br-personal-data")],
    ["aprender a LGPD", BRAZIL, law("br-personal-data")],
    ["higiene na padaria", BRAZIL, law("br-food")],
    ["higiene na nossa padaria", BRAZIL, law("br-food")],
  ])("does it in Portuguese for “%s”", (need, place, opens) => {
    expect(matchNeed({ locale: "pt", need, place })).toStrictEqual(opens);
  });

  it.each([
    "handle refunds after 30 days the new way",
    "learn our privacy policy",
    "use Excel better",
    "raise money for the new shop",
    "prepare tax returns",
    "speak English with customers",
    "drive a forklift",
  ])("leaves “%s” for somebody to read", (need) => {
    expect(matchNeed({ locale: "en", need, place: NEW_YORK })).toBeNull();
  });

  it("opens what Spain's law calls sexual violence for “acoso”", () => {
    expect(matchNeed({ locale: "es", need: "acoso", place: { country: "ES" } })).toStrictEqual(
      law("es-sexual-violence"),
    );
  });

  it("opens the course a law's own page names, wherever they are", () => {
    const need = "Assédio e violência no trabalho";

    expect(matchNeed({ locale: "pt", need, place: NEW_YORK })).toStrictEqual(law("br-harassment"));
  });
});

describe(findPickedState, () => {
  it.each([
    ["Sexual harassment at work, New York", { country: "US", region: "NY" }],
    ["Acoso sexual en el trabajo, Nueva York", { country: "US", region: "NY" }],
    ["Sexual harassment at work, Connecticut, Delaware and Maine", null],
    ["Harassment at work", null],
    ["harassment training", null],
  ])("reads the state of a course somebody picked, and guesses none: “%s”", (need, state) => {
    expect(findPickedState(need)).toStrictEqual(state);
  });
});
