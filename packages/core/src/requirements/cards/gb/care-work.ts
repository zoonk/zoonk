import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { ENGLAND, NORTHERN_IRELAND, SCOTLAND, UNITED_KINGDOM, WALES } from "./places";
import {
  CARE_ENGLAND,
  CARE_HOMES_NORTHERN_IRELAND,
  CARE_SCOTLAND,
  CARE_SERVICES_SCOTLAND,
  CARE_WALES,
  CQC_SAFEGUARDING,
  CQC_SAFE_CARE,
  CQC_STAFFING,
  HOME_CARE_NORTHERN_IRELAND,
} from "./texts/care";

const england = (article: string) => ({ article, text: CARE_ENGLAND.id });
const cqc = (article: string) => ({ article, text: CQC_STAFFING.id });
const safeCare = (article: string) => ({ article, text: CQC_SAFE_CARE.id });
const homes = (article: string) => ({ article, text: CARE_HOMES_NORTHERN_IRELAND.id });
const atHome = (article: string) => ({ article, text: HOME_CARE_NORTHERN_IRELAND.id });

const SAFEGUARDING = { article: "Safeguarding", text: CQC_SAFEGUARDING.id };
const RESTRAINT = { article: "Restraint", text: CQC_SAFEGUARDING.id };
const SCOTTISH = { article: "8(1)", text: CARE_SCOTLAND.id };
const WELSH = { article: "36(2)", text: CARE_WALES.id };

const IN_ENGLAND = { places: [ENGLAND] };
const IN_NORTHERN_IRELAND = { places: [NORTHERN_IRELAND] };

export const gbCareWork: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [england("18(2)(a)"), SCOTTISH, WELSH, homes("20(1)(c)(i)"), atHome("16(2)(a)")],
      id: "job",
      who: { en: "Somebody who knows the job" },
      words: { en: "What each person’s job needs" },
    },
    {
      alsoIn: [
        {
          places: [NORTHERN_IRELAND],
          words: { en: "In Northern Ireland, training is one way to prevent it" },
        },
      ],
      by: "lesson",
      for: { places: [ENGLAND, NORTHERN_IRELAND] },
      from: [SAFEGUARDING, homes("14(4)"), atHome("15(9)")],
      id: "safeguarding",
      words: { en: "Noticing abuse, and who to tell" },
    },
    {
      by: "person",
      for: IN_ENGLAND,
      from: [RESTRAINT],
      id: "restraint",
      who: { en: "Somebody trained in it" },
      words: { en: "When holding somebody back is allowed, and that it’s the last thing to do" },
    },
    {
      by: "person",
      for: IN_ENGLAND,
      from: [safeCare("Medicines")],
      id: "medicines",
      who: { en: "Somebody trained in it" },
      words: { en: "Giving medicines, for whoever does, checked again from time to time" },
    },
    {
      alsoIn: [{ places: [ENGLAND], words: { en: "In England, in care at home too" } }],
      by: "person",
      for: { places: [ENGLAND, NORTHERN_IRELAND] },
      from: [cqc("First aid"), homes("14(2)(d)")],
      id: "first-aid",
      who: { en: "A first aid school" },
      words: { en: "First aid, in care homes" },
    },
    {
      by: "person",
      for: IN_NORTHERN_IRELAND,
      from: [atHome("15(8)")],
      id: "moving",
      who: { en: "Somebody who knows how to move people" },
      words: { en: "In care at home: moving people safely, and any special equipment" },
    },
    {
      by: "person",
      for: IN_NORTHERN_IRELAND,
      from: [homes("27(4)(e)")],
      id: "fire",
      who: { en: "Somebody who knows fire safety" },
      words: { en: "Preventing fires, in a care home" },
    },
    {
      by: "company",
      for: { places: [ENGLAND, WALES] },
      from: [cqc("18(2)(a)"), WELSH],
      id: "induction",
      todo: { en: "Plan the first days of new staff" },
      words: { en: "An induction that gets each new person ready for their job" },
    },
    {
      by: "company",
      for: IN_NORTHERN_IRELAND,
      from: [atHome("16(5)")],
      id: "first-days",
      todo: { en: "Give new home care staff 3 days of induction" },
      words: {
        en: "For somebody new in care at home, unless you only act as an employment agency: at least 3 full working days of induction, with a qualified colleague on every visit meanwhile. The rule asks for more",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [
    {
      for: IN_ENGLAND,
      from: [cqc("What it can do"), england("22(2)")],
      kind: "says",
      words: {
        en: "The CQC can act on your registration. Unsafe care that harms somebody, or could, can go to court",
      },
    },
    {
      for: IN_NORTHERN_IRELAND,
      from: [homes("36(1)"), homes("36(2)"), atHome("32(1)"), atHome("32(2)")],
      kind: "says",
      words: {
        en: "It’s an offence, except for the provider’s and manager’s own training. It goes to court only after the regulator has given you notice",
      },
    },
    NOT_READ,
  ],
  groups: [
    {
      again: [
        {
          for: IN_ENGLAND,
          from: [SAFEGUARDING, cqc("18(2)(a)")],
          kind: "says",
          months: "companySets",
          words: { en: "“At appropriate intervals”, says the CQC’s guidance, with no number." },
        },
        {
          for: IN_NORTHERN_IRELAND,
          from: [homes("10(2)"), homes("10(3)"), atHome("11(2)"), atHome("11(3)")],
          kind: "says",
          months: "companySets",
          words: {
            en: "“From time to time”, for the registered provider and manager. For the others, the law doesn’t say.",
          },
        },
        silent(CARE_WALES, CARE_SCOTLAND),
      ],
      first: [
        {
          countedFrom: "firstDay",
          for: IN_ENGLAND,
          from: [SAFEGUARDING, cqc("18(2)(a)")],
          kind: "says",
          limits: [],
          words: {
            en: "Abuse and how to report it is part of the induction, says the CQC’s guidance.",
          },
        },
        {
          countedFrom: "firstDay",
          for: IN_NORTHERN_IRELAND,
          from: [atHome("16(5)")],
          kind: "says",
          limits: [],
          words: {
            en: "In care at home, unless you only act as an employment agency: before they visit anybody without a trained colleague.",
          },
        },
        {
          countedFrom: "firstDay",
          for: { places: [WALES] },
          from: [WELSH],
          kind: "says",
          limits: [],
          words: { en: "They get an induction, volunteers too." },
        },
        silent(CARE_SCOTLAND),
      ],
      from: [england("18(2)(a)"), SCOTTISH, WELSH, homes("20(1)(c)(i)"), atHome("16(2)(a)")],
      holds: [NOT_READ],
      id: "care-staff",
      isEveryone: true,
      /** Northern Ireland's three days are in a line above, since a length here is in hours. */
      lasts: [
        { ...NOT_READ, for: IN_NORTHERN_IRELAND },
        silent(CARE_ENGLAND, CQC_STAFFING, CARE_SCOTLAND, CARE_WALES),
      ],
      starts: [NOT_READ],
      who: { en: "Everybody who works in the care you give" },
    },
  ],
  id: "gb-care-work",
  languages: ["en"],
  name: { en: "Training for care staff" },
  online: [NOT_READ],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [
      {
        after: "event",
        for: IN_NORTHERN_IRELAND,
        from: [homes("19(4)"), atHome("21(1)")],
        kind: "says",
        words: {
          en: "From the last entry: at least 6 years in a care home, and at least 8 for care at home",
        },
        years: 8,
      },
      NOT_READ,
    ],
    keeps: [
      {
        fields: [],
        for: IN_ENGLAND,
        from: [cqc("All training")],
        kind: "says",
        words: {
          en: "Who has done what, so you can act when somebody hasn’t. It’s the CQC’s guidance.",
        },
      },
      {
        fields: [],
        for: IN_NORTHERN_IRELAND,
        from: [homes("schedule 4"), atHome("schedule 4")],
        kind: "says",
        words: { en: "A record of the training each person took, kept there." },
      },
      NOT_READ,
    ],
  },
  subject: "careWork",
  texts: [
    CARE_ENGLAND,
    CQC_STAFFING,
    CQC_SAFEGUARDING,
    CQC_SAFE_CARE,
    CARE_SCOTLAND,
    CARE_SERVICES_SCOTLAND,
    CARE_WALES,
    CARE_HOMES_NORTHERN_IRELAND,
    HOME_CARE_NORTHERN_IRELAND,
  ],
  who: {
    alsoIn: [
      {
        places: [{ country: "GB", region: "ENG" }],
        words: {
          en: "In England, everybody registered with the Care Quality Commission, clinics and dentists too.",
        },
      },
      {
        places: [{ country: "GB", region: "SCT" }],
        words: { en: "In Scotland, day care for children too." },
      },
      {
        places: [
          { country: "GB", region: "WLS" },
          { country: "GB", region: "NIR" },
        ],
        words: {
          en: "In Wales and Northern Ireland, care homes and care at home: Northern Ireland’s nursing homes have rules of their own.",
        },
      },
    ],
    from: [
      england("18(2)(a)"),
      SCOTTISH,
      { article: "47(1)", text: CARE_SERVICES_SCOTLAND.id },
      WELSH,
      homes("20(1)(c)(i)"),
      atHome("16(2)(a)"),
    ],
    line: [
      {
        for: { places: [ENGLAND] },
        words: { en: "Everybody registered with the Care Quality Commission" },
      },
      {
        for: { places: [SCOTLAND] },
        words: { en: "Care homes, care at home, nurse agencies and day care for children" },
      },
      { words: { en: "Care homes and care at home" } },
    ],
    words: { en: "Whoever gives care. The law doesn’t name one course for everybody." },
  },
  work: ["careForPeople", "children", "healthCare"],
});
