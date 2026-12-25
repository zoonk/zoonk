import { type TestCase } from "@/lib/types";

export type ReadPracticeScreensInput = { screens: string[]; taught: string };

/** What each screen's key says, and whether the screen is one nobody could answer by itself. */
export type ReadPracticeScreensExpected = { key: string[]; isUnclear: boolean }[];

type Screen = { key: string; text: string; unclear?: string };

function practiceCase({
  id,
  language,
  screens,
  taught,
}: {
  id: string;
  language: string;
  screens: Screen[];
  taught: string;
}): TestCase<ReadPracticeScreensExpected, ReadPracticeScreensInput> {
  return {
    expectations: screens
      .flatMap(({ unclear }, index) => (unclear ? [`Screen ${index + 1}: ${unclear}`] : []))
      .join(" "),
    expected: screens.map(({ key, unclear }) => ({
      isUnclear: Boolean(unclear),
      key: key.split(" "),
    })),
    id,
    language,
    userInput: { screens: screens.map(({ text }) => text), taught },
  };
}

export const TEST_CASES = [
  practiceCase({
    id: "en-library-returns",
    language: "en",
    screens: [
      {
        key: "B",
        text: "Dana brings back a cookbook.\nDue: Friday\nReturned: Monday after\nDoes she pay a fee?\nA: No fee\nB: Pays a fee",
      },
      {
        key: "A",
        text: "Dana brings back a travel guide.\nDue: Friday\nReturned: Thursday\nDoes she pay a fee?\nA: No fee\nB: Pays a fee",
      },
      {
        key: "B",
        text: "Dana brings back a novel on Saturday.\nPages: 310\nBorrowed: twice before\nDoes she pay a fee?\nA: No fee\nB: Pays a fee",
        unclear: "It never says when the novel was due.",
      },
      {
        key: "A",
        text: "This one came back the same day as the cookbook.\nDue: the week after\nDoes she pay a fee?\nA: No fee\nB: Pays a fee",
        unclear: "It points at the cookbook, whose return day only another screen shows.",
      },
    ],
    taught: "A book costs a fee only when it comes back after its due date.",
  }),
  practiceCase({
    id: "pt-frete-gratis",
    language: "pt",
    screens: [
      {
        key: "A",
        text: "Lucas quer dois livros.\nCompra do Lucas: 140 R$\nFrete grátis a partir de: 120 R$\nEle paga frete?\nA: Não paga\nB: Paga",
      },
      {
        key: "A",
        text: "Marina escolheu um abajur.\nCompra da Marina: 95 R$\nFrete grátis a partir de: 120 R$\nEla paga frete?\nA: Não paga\nB: Paga",
        unclear: "The key is wrong: 95 doesn't reach 120, so she pays.",
      },
      {
        key: "A",
        text: "Rui levou um tapete.\nCompra do Rui: 120 R$\nFrete grátis a partir de: 120 R$\nEle paga frete?\nA: Não paga\nB: Paga",
      },
    ],
    taught: "O frete sai de graça quando a compra alcança o valor mínimo.",
  }),
  practiceCase({
    id: "es-ordenar-mudanza",
    language: "es",
    screens: [
      {
        key: "B",
        text: "Inés envuelve los platos en papel.\n____\n¿Y después?\nA: Coloca los platos en el armario nuevo.\nB: Mete los platos envueltos en una caja.\nC: Abre la caja en la casa nueva.",
      },
      {
        key: "C",
        text: "Inés envuelve los platos en papel.\nMete los platos envueltos en una caja.\nCierra la caja con cinta.\n____\n¿Y después?\nA: Abre la caja en la casa nueva.\nB: Coloca los platos en el armario nuevo.\nC: Escribe «Cocina» en un lado de la caja.",
      },
      {
        key: "A",
        text: "Inés envuelve los platos en papel.\nMete los platos envueltos en una caja.\nCierra la caja con cinta.\n____\n¿Y después?\nA: Escribe «Cocina» en un lado de la caja.\nB: Escribe «Frágil» en la tapa de la caja.",
        unclear: "Both labels can be written first.",
      },
    ],
    taught: "Una caja bien cerrada y con nombre se abre en el cuarto correcto.",
  }),
  practiceCase({
    id: "de-brief-an-den-vermieter",
    language: "de",
    screens: [
      {
        key: "B",
        text: "Brief an die Hausverwaltung\nDie Heizung im Bad ist seit Montag kalt. Meine Nachbarn sind sehr nett. Bitte schicken Sie bis Freitag jemanden.\nWas soll die Verwaltung tun? (1 to press)\nA: Die Heizung im Bad ist seit Montag kalt.\nB: Bitte schicken Sie bis Freitag jemanden.\nC: Meine Nachbarn sind sehr nett.",
      },
      {
        key: "A",
        text: "Brief an die Hausverwaltung\nDie Heizung im Bad ist seit Montag kalt. Meine Nachbarn sind sehr nett. Bitte schicken Sie bis Freitag jemanden.\nWas ist kaputt? (1 to press)\nA: Die Heizung im Bad ist seit Montag kalt.\nB: Bitte schicken Sie bis Freitag jemanden.\nC: Meine Nachbarn sind sehr nett.",
      },
      {
        key: "C",
        text: "Brief an die Hausverwaltung\nDie Heizung im Bad ist seit Montag kalt. Meine Nachbarn sind sehr nett. Bitte schicken Sie bis Freitag jemanden.\nWelcher Satz passt zu dem Beispiel von vorhin? (1 to press)\nA: Die Heizung im Bad ist seit Montag kalt.\nB: Bitte schicken Sie bis Freitag jemanden.\nC: Meine Nachbarn sind sehr nett.",
        unclear: "It asks about an earlier example this screen doesn't show.",
      },
    ],
    taught: "Ein guter Brief sagt, was los ist und was der andere tun soll.",
  }),
  practiceCase({
    id: "en-greeting-program",
    language: "en",
    screens: [
      {
        key: "A",
        text: 'A café screen greets each guest by name. It still says the same thing to everyone.\nname = input("Your name? ")\nprint("Welcome,", ____)\nGreet the person who typed.\nA: name\nB: "name"',
      },
      {
        key: "A B",
        text: 'The kitchen wants the table number after the name, with a comma between them.\nname = "Ada"\ntable = 4\nprint(____)\nAda 4\nShow the name, then the table. (put 2 pieces in order)\nA: name, \nB: table\nC: "table"',
      },
      {
        key: "B",
        text: "The owner changed her mind about the total.\ntotal = 12\nprint(____)\nShow the other one.\nA: total + 2\nB: total * 2",
        unclear: "Nothing says what the other one is.",
      },
    ],
    taught: "A name without quotes gives what it holds, and quotes give the letters themselves.",
  }),
  practiceCase({
    id: "ja-okashi-dilution",
    language: "ja",
    screens: [
      {
        key: "A",
        text: "健さんは濃縮ジュースを薄めます。\n濃縮ジュース: 50 ml\n水: 200 ml\n必要な割合: ジュース1に水4\nこの割合で合っていますか？\nA: 合っている\nB: 水が足りない",
      },
      {
        key: "B",
        text: "友だちの分も作ります。\n濃縮ジュース: 100 ml\n水: 300 ml\n必要な割合: ジュース1に水4\nこの割合で合っていますか？\nA: 合っている\nB: 水が足りない",
      },
      {
        key: "B",
        text: "健さんは別の飲み物も作ります。\n濃縮ジュース: 100 ml\nこの割合で合っていますか？\nA: 合っている\nB: 水が足りない",
        unclear: "It shows neither the water nor the ratio.",
      },
    ],
    taught: "ジュースの量に、割合の水の数をかけると、必要な水の量がわかります。",
  }),
];
