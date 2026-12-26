import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { ENGLAND } from "./places";
import { EARLY_YEARS, SCHOOLS_FIRST_AID } from "./texts/care";

const framework = (article: string) => ({ article, text: EARLY_YEARS.id });

const RATIO = { article: "Early years", text: SCHOOLS_FIRST_AID.id };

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
      words: { en: "The course for whoever leads on protecting children" },
    },
    {
      by: "person",
      for: { groups: ["first-aiders"] },
      from: [framework("3.37"), framework("annex A")],
      id: "first-aid",
      who: { en: "A first aid school" },
      words: { en: "First aid for babies and children, the full course" },
    },
    {
      by: "person",
      for: { groups: ["newly-qualified"] },
      from: [RATIO],
      id: "short-first-aid",
      who: { en: "A first aid school" },
      words: { en: "First aid for babies and children: the shorter emergency course is enough" },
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
      todo: { en: "Let parents see who knows first aid" },
      words: { en: "Letting parents see the first aid certificates, or a list of who has one" },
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
          from: [framework("3.39"), RATIO],
          kind: "says",
          limits: [{ months: 3 }],
          words: {
            en: "Without it by then, they stop counting in the staff for each child, unless a disability keeps them from it.",
          },
        },
      ],
      from: [framework("3.39")],
      holds: [{ from: [framework("3.39")], kind: "says", months: 36 }],
      id: "newly-qualified",
      lasts: [{ from: [framework("annex A")], kind: "says", minutes: 360 }],
      who: {
        en: "Whoever counts in the staff for each child, with a level 2 or 3 childcare qualification from 30 June 2016 or later",
      },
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
          en: "The first aid certificates, or a list of who has one, that parents can see.",
        },
      },
    ],
  },
  subject: "childcare",
  texts: [EARLY_YEARS, SCHOOLS_FIRST_AID],
  who: {
    from: [framework("introduction")],
    line: [
      {
        words: {
          en: "Nurseries on the early years register, and schools with a nursery or reception class",
        },
      },
    ],
    words: {
      en: "In England, nurseries on Ofsted’s early years register, and schools with a nursery or reception class: it covers children up to the 31 August after they turn 5. Childminders, and staff who qualified by experience, have rules of their own.",
    },
  },
  work: ["children"],
});
