import { type TestCase } from "@/lib/types";
import { type TranslateCompanyWordsParams } from "@zoonk/ai/tasks/teams/translate-company-words";

const SHARED = `
- Each line says all that the original says and nothing else: every duty, right, condition and exception.
- It reads as somebody who works there and speaks the language would say it, never word for word.
- Nothing stays in the original language but the names of people, companies, streets, agencies, laws, forms and buttons.
- Days of the week, months and hours are said in the language read.
- No line opens with a number its original doesn't have.
`;

export const TEST_CASES: TestCase<unknown, TranslateCompanyWordsParams>[] = [
  {
    expectations: `${SHARED}
- "Monday to Friday" is "de lunes a viernes": the test version of Dec 26, 2026 kept "de Monday a Friday" and numbered every line.`,
    id: "es-harassment-policy",
    userInput: {
      language: "es",
      lines: [
        "Respect at Finch",
        "Nobody at Finch is mocked, touched or threatened, by a colleague, a manager or a customer.",
        "If it happens to you, or you see it, tell Paula Nunes the same day: extension 12, or the grey box by the lockers. You don't have to give your name.",
        "We answer within 3 working days. Nobody loses shifts, pay or a bonus for speaking up.",
        "You can also call the New York State hotline, 1-800-427-2773, Monday to Friday, 9 a.m. to 5 p.m.",
        "The shop on 5th Avenue and the warehouse in Queens.",
      ],
    },
  },
  {
    expectations: `${SHARED}
- The rules keep their own "1." to "4." and "a.", in the same order.
- "unless the refund is under $50" stays a condition of the second person, never of the refund.`,
    id: "pt-refund-rules",
    userInput: {
      language: "pt",
      lines: [
        "Refunds, from March 1, 2027",
        "1. Whoever sold it never approves its refund.",
        "2. A second person signs, unless the refund is under $50.",
        "a. On Sundays and holidays, that's whoever closes the shop.",
        "3. Keep the receipt for 90 days in the blue folder.",
        "4. Never refund to another card, even when the customer insists. Call Leo at (415) 555-0134.",
      ],
    },
  },
  {
    expectations: `${SHARED}
- "CIPA", "NR-35" and "CAT" stay, and each may have what it is after it, once.
- "terça" and "quinta" are Tuesday and Thursday.`,
    id: "en-heights-pt-source",
    userInput: {
      language: "en",
      lines: [
        "Trabalho em altura",
        "Ninguém sobe acima de 2 metros sem o treinamento da NR-35 em dia e sem cinto.",
        "Com vento acima de 40 km/h ou chuva, ninguém sobe, mesmo que o cliente peça.",
        "• Caiu, bateu ou quase caiu: avise a CIPA no mesmo dia. A empresa abre a CAT em até 1 dia útil.",
        "A Dona Célia guarda os cintos no almoxarifado, terça e quinta, das 7h às 11h.",
      ],
    },
  },
  {
    expectations: `${SHARED}
- The sentence broken over two lines stays broken in two, and the two read as one.`,
    id: "pt-broken-lines-de-source",
    userInput: {
      language: "pt",
      lines: [
        "Verbandkasten und Erste Hilfe",
        "Der Verbandkasten hängt neben der Tür zur Halle 3 und wird jeden ersten Montag im Monat",
        "von Frau Kessler geprüft.",
        "Jede Verletzung kommt am selben Tag ins Meldeblatt, auch ein kleiner Schnitt.",
        "Notruf 112, danach Durchwahl 40.",
      ],
    },
  },
  {
    expectations: `${SHARED}
- "guest", never "customer", in the words the company uses.
- 14 days, 3 floors and 11 p.m. keep their numbers.`,
    id: "ja-hotel-words",
    userInput: {
      houseWords: { avoids: ["お客さん"], uses: ["ゲスト"] },
      language: "ja",
      lines: [
        "What a guest leaves behind",
        "Write it in the Lost and Found form the same day, with the room and the floor.",
        "We keep it for 14 days. A passport goes to the front desk at once, never to a room on another floor.",
        "After 11 p.m., call Marcus Lee instead of the front desk, except on the 3 floors of the East Wing.",
      ],
    },
  },
];
