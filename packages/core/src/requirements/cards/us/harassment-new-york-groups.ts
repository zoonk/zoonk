import { type LawGroup } from "../../requirement-contract";
import { NYC_HARASSMENT_FAQ, NY_HARASSMENT_FAQ, NY_LABOR_201_G } from "./texts/new-york-work";

const law = (article: string) => ({ article, text: NY_LABOR_201_G.id });

const state = (article: string) => ({ article, text: NY_HARASSMENT_FAQ.id });

const city = (article: string) => ({ article, text: NYC_HARASSMENT_FAQ.id });

export const newYorkHarassmentGroups: LawGroup[] = [
  {
    again: [
      {
        from: [law("2(c)"), state("Training, question 2"), city("question 14")],
        kind: "says",
        months: 12,
      },
    ],
    first: [
      {
        countedFrom: "firstDay",
        from: [state("Training, question 3")],
        kind: "says",
        limits: [],
        words: {
          en: "As soon as they’re hired, if you can. The state sets no day.",
          es: "Apenas entran, si puedes. El estado no define un día.",
        },
      },
    ],
    from: [law("2(c)"), state("Training, questions 1 and 6"), city("questions 1, 3 and 4")],
    holds: [{ kind: "notRead" }],
    id: "everybody",
    isEveryone: true,
    lasts: [{ kind: "silent", read: [NY_LABOR_201_G.id] }],
    reaches: [],
    starts: [{ kind: "notRead" }],
    who: { en: "Every employee, managers too", es: "Todo el personal, también quien supervisa" },
  },
];
