import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { ENGLAND } from "./places";
import { EARLY_YEARS } from "./texts/care";

const framework = (article: string) => ({ article, text: EARLY_YEARS.id });

const shared = {
  holds: [silent(EARLY_YEARS)],
  starts: [silent(EARLY_YEARS)],
} satisfies Partial<LawGroup>;

export const gbChildcare: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      for: { groups: ["everybody"] },
      from: [framework("3.34")],
      id: "induction",
      words: {
        en: "Getting children out in an emergency, protecting them from harm, and staying safe at work",
      },
    },
    {
      by: "lesson",
      for: { groups: ["child-carers"] },
      from: [framework("3.31"), framework("annex C")],
      id: "safeguarding",
      words: { en: "The kinds of abuse and neglect, their signs, and what to do about a worry" },
    },
    {
      by: "person",
      for: { groups: ["child-carers"] },
      from: [framework("3.32")],
      id: "lead",
      who: { en: "A course for safeguarding leads" },
      words: { en: "The longer course for whoever leads on protecting children" },
    },
    {
      by: "person",
      for: { groups: ["first-aiders", "newly-qualified"] },
      from: [framework("3.37"), framework("annex A")],
      id: "first-aid",
      who: { en: "A first aid school" },
      words: { en: "First aid for babies and children, the full course" },
    },
    {
      by: "lesson",
      from: [framework("food hygiene")],
      id: "food",
      words: { en: "Food hygiene, for whoever prepares or handles food" },
    },
    {
      by: "company",
      from: [framework("3.40")],
      id: "certificates",
      todo: { en: "Show parents who knows first aid" },
      words: {
        en: "The first aid certificates, or a list of who has one, where parents can see them",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      ...shared,
      again: [silent(EARLY_YEARS)],
      first: [
        {
          countedFrom: "firstDay",
          from: [framework("3.34")],
          kind: "says",
          limits: [],
          words: { en: "As their induction." },
        },
      ],
      from: [framework("3.34")],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(EARLY_YEARS)],
      who: { en: "Everybody who works there" },
    },
    {
      ...shared,
      again: [{ from: [framework("3.33")], kind: "says", months: 24 }],
      first: [silent(EARLY_YEARS)],
      from: [framework("3.31")],
      id: "child-carers",
      lasts: [silent(EARLY_YEARS)],
      who: { en: "Whoever works with the children" },
    },
    {
      ...shared,
      again: [{ from: [framework("3.37")], kind: "says", months: 36 }],
      first: [
        {
          countedFrom: "newRole",
          from: [framework("3.37")],
          kind: "says",
          limits: [],
          words: {
            en: "At least one of them is there whenever children are, and on every outing.",
          },
        },
      ],
      from: [framework("3.37")],
      holds: [{ from: [framework("3.37")], kind: "says", months: 36 }],
      id: "first-aiders",
      lasts: [{ from: [framework("annex A")], kind: "says", minutes: 720 }],
      who: { en: "Your first-aiders for children" },
    },
    {
      ...shared,
      again: [{ from: [framework("3.39")], kind: "says", months: 36 }],
      first: [
        {
          countedFrom: "firstDay",
          from: [framework("3.39")],
          kind: "says",
          limits: [{ months: 3 }],
          words: { en: "Until then they don’t count in the number of staff for each child." },
        },
      ],
      from: [framework("3.39")],
      holds: [{ from: [framework("3.39")], kind: "says", months: 36 }],
      id: "newly-qualified",
      lasts: [{ from: [framework("annex A")], kind: "says", minutes: 720 }],
      who: { en: "Whoever got a level 2 or 3 childcare qualification after 30 June 2016" },
    },
  ],
  id: "gb-childcare",
  languages: ["en"],
  name: { en: "Looking after young children in England" },
  online: [
    {
      from: [framework("annex A")],
      kind: "says",
      words: { en: "First aid for emergencies, no: the teacher has to be in the room." },
    },
  ],
  places: [ENGLAND],
  proof: {
    keepFor: [silent(EARLY_YEARS)],
    keeps: [
      {
        fields: ["personName"],
        from: [framework("3.40")],
        kind: "says",
        words: {
          en: "The first aid certificates, or a list of who has one, where parents can see them.",
        },
      },
    ],
  },
  subject: "childcare",
  texts: [EARLY_YEARS],
  who: {
    from: [framework("introduction")],
    line: [
      { words: { en: "Nurseries on the early years register, and schools with children under 5" } },
    ],
    words: {
      en: "In England, nurseries on Ofsted’s early years register, and schools with children under 5. Childminders have their own version.",
    },
  },
  work: ["children"],
});
