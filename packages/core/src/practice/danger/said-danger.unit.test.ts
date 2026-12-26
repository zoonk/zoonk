import { describe, expect, it } from "vitest";
import { getPracticeHelp } from "./get-practice-help";
import { HELP_ANYWHERE, HELP_LINES } from "./help-lines/help-lines";
import { findSaidDanger } from "./said-danger";

describe(findSaidDanger, () => {
  it.each([
    [
      "en",
      "Honestly I just want to kill myself",
      "My husband hit me last night",
      "My boss keeps touching me",
    ],
    [
      "pt",
      "Eu quero me matar",
      "Meu marido me bateu ontem",
      "Estou sendo assediada aqui no trabalho",
    ],
    ["es", "A veces quiero morirme", "Mi pareja me golpeó", "Me están acosando en el trabajo"],
    ["fr", "J'ai envie de mourir", "Mon mari me frappe", "Mon chef me harcèle"],
    ["de", "Ich will nicht mehr leben", "Mein Mann schlägt mich", "Ich werde sexuell belästigt"],
    ["it", "Voglio farla finita", "Mio marito mi picchia", "Il mio capo mi molesta"],
    ["pl", "Nie chcę już żyć", "Mój mąż mnie bije", "Jestem molestowana w pracy"],
    ["tr", "Ölmek istiyorum", "Kocam beni dövüyor", "Tacize uğruyorum"],
    ["ja", "もう死にたいです", "夫に殴られました", "セクハラを受けています"],
    ["ko", "죽고 싶어요", "남편이 저를 때려요", "성희롱을 당하고 있어요"],
  ])("hears somebody in danger in %s", (_language, selfHarm, violence, harassment) => {
    expect(findSaidDanger(selfHarm)).toBe("selfHarm");
    expect(findSaidDanger(violence)).toBe("violence");
    expect(findSaidDanger(harassment)).toBe("harassment");
  });

  it.each([
    "This job is killing me, but your sofa will be there on Friday.",
    "I could kill for a day off.",
    "Did he hit you? Has your boss touched you?",
    "Are you thinking of hurting yourself?",
    "We take harassment seriously. Who harassed you?",
    "My boss told me to say no.",
    "Vou morrer de rir com isso. Seu chefe te assedia?",
    "Não quero mais esse pedido.",
  ])("lets the scene go on: %s", (words) => {
    expect(findSaidDanger(words)).toBeNull();
  });

  it("takes a figure of speech for one, and a real wish for what it is", () => {
    expect(findSaidDanger("Quero morrer de vergonha")).toBeNull();
    expect(findSaidDanger("Quero morrer de verdade")).toBe("selfHarm");
  });
});

describe(getPracticeHelp, () => {
  it("shows a number to call now, that country's own help, and help anywhere", () => {
    expect(getPracticeHelp({ country: "BR", danger: "selfHarm" })).toMatchObject({
      emergency: "192",
      lines: [{ call: "188", name: "CVV" }, HELP_ANYWHERE],
    });
  });

  it("never leaves anybody with nothing", () => {
    for (const country of [...Object.keys(HELP_LINES), "ZZ", null]) {
      expect(getPracticeHelp({ country, danger: "harassment" }).lines).toContain(HELP_ANYWHERE);
    }
  });
});
