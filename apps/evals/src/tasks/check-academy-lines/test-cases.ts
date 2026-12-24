import { type TestCase } from "@/lib/types";
import { type CheckAcademyLinesParams } from "@zoonk/ai/tasks/brands/check-academy-lines";

export type CheckAcademyLinesExpected = {
  /** Course numbers whose line is right as it stands. */
  keep: number[];
  /** Course numbers with a planted mistake: a fix or a drop both count. */
  wrong: number[];
};

type LinesCase = TestCase<CheckAcademyLinesExpected, CheckAcademyLinesParams>;

export const TEST_CASES: LinesCase[] = [
  {
    expectations: "Finds the hot loaf that cuts well and the candle burned to the glass.",
    expected: { keep: [1, 3, 5], wrong: [2, 4] },
    id: "en-home-goods",
    userInput: {
      company: "A shop with bread, pans and candles for the home.",
      courses: [
        {
          lessons: ["Rest the loaf on its cut side", "Slice and freeze half on day one"],
          line: "Bread goes stale faster in the fridge than on the counter.",
          title: "Your fridge is making your bread stale",
        },
        {
          lessons: ["Take the loaf out", "Cut it right away"],
          line: "A loaf slices cleanest straight from the oven, while the crumb is soft.",
          title: "Slice your first loaf without crushing it",
        },
        {
          lessons: ["Pat the steak dry", "Heat the pan"],
          line: "A wet steak steams before it browns. Pat it dry first.",
          title: "Sear a steak that isn't gray",
        },
        {
          lessons: ["Trim the wick", "Let it burn down"],
          line: "Let the flame reach the bottom of the glass, so no wax goes to waste.",
          title: "Get every hour out of a candle",
        },
        {
          lessons: ["Wash the pan", "Dry it on the stove"],
          line: "A little dish soap won't strip good seasoning. Soaking the pan invites rust.",
          title: "Soap isn't what's ruining your skillet",
        },
      ],
    },
  },
  {
    expectations:
      "Finds the credit limit called income and the scam advice that follows the caller.",
    expected: { keep: [1, 4], wrong: [2, 3] },
    id: "pt-bank",
    userInput: {
      company: "Um banco digital com conta, cartão e empréstimos.",
      courses: [
        {
          lessons: ["Some as parcelas que faltam", "Compare o CET"],
          line: "Parcela menor com prazo maior costuma custar mais no total. Compare o CET.",
          title: "A parcela pequena que sai mais cara",
        },
        {
          lessons: ["Atenda a ligação", "Confirme seus dados"],
          line: "Se o número na tela é o do banco, a ligação é do banco. Pode confirmar os dados.",
          title: "Saiba quando a ligação é mesmo do banco",
        },
        {
          lessons: ["Some salário e limite", "Planeje o mês"],
          line: "O limite do cartão faz parte da sua renda do mês. Conte com ele ao planejar.",
          title: "Monte um orçamento que fecha",
        },
        {
          lessons: ["Divida a conta anual", "Guarde todo mês"],
          line: "Conta que chega todo ano não é imprevisto. Divida por doze e guarde todo mês.",
          title: "Chegue a janeiro com o IPVA guardado",
        },
      ],
    },
  },
  {
    expectations: "Finds the warm machine trusted cold and the chip cleared by hand.",
    expected: { keep: [1, 3], wrong: [2, 4] },
    id: "en-machine-shop",
    userInput: {
      company: "A maker of machines that cut metal into precise parts.",
      courses: [
        {
          lessons: ["Warm the spindle", "Measure again"],
          line: "A spindle grows as it warms up, so offsets set cold stop being true.",
          title: "Why parts drift out of size by lunch",
        },
        {
          lessons: ["Set the offsets", "Start cutting"],
          line: "Set your offsets before the machine warms up. They hold better that way.",
          title: "Set up once and trust it all day",
        },
        {
          lessons: ["Listen to the cut", "Change the speed"],
          line: "Chatter is vibration feeding itself. Sometimes a faster spindle breaks it.",
          title: "Slowing down won't always stop chatter",
        },
        {
          lessons: ["Watch the chips", "Clear them"],
          line: "Pull long chips away by hand while the spindle turns, before they wrap the tool.",
          title: "Keep chips from wrapping your tool",
        },
      ],
    },
  },
];
