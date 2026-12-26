import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import { HSE_SHARPS, SHARPS, SHARPS_NORTHERN_IRELAND } from "./texts/dangerous-work";
import { BIOLOGICAL_AGENTS, COSHH, COSHH_NORTHERN_IRELAND } from "./texts/hazards";

const coshh = inBoth(COSHH, COSHH_NORTHERN_IRELAND);
const sharps = inBoth(SHARPS, SHARPS_NORTHERN_IRELAND);
const READ = [COSHH, COSHH_NORTHERN_IRELAND, SHARPS, SHARPS_NORTHERN_IRELAND];

export const gbBlood: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: coshh("12(2)"),
      id: "infection",
      words: {
        en: "What blood and body fluids can pass on, and how to protect yourself and others",
      },
    },
    {
      by: "person",
      for: { groups: ["sharps-users"] },
      from: sharps("6(4)", "schedule 2"),
      id: "needles",
      who: { en: "Somebody who knows the needles and sharps you use" },
      words: {
        en: "Using and throwing away needles and sharps safely, the safer kinds, and what happens if one injures somebody",
      },
    },
    {
      by: "company",
      for: { groups: ["sharps-users"] },
      from: sharps("7(1)"),
      id: "record-injuries",
      todo: { en: "Write down each injury with a sharp" },
      words: {
        en: "A record of each injury with a needle, a scalpel or another sharp, why it happened, and what you changed",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: coshh("12(2)"),
      kind: "says",
      words: { en: "Your look at the risks: what you found is part of the training" },
    },
  ],
  cost: SAFETY_COST,
  groups: [
    {
      again: [silent(...READ)],
      first: [silent(...READ)],
      from: [...coshh("12(1)"), { article: "2(1)", text: BIOLOGICAL_AGENTS.id }],
      holds: [silent(...READ)],
      id: "exposed",
      lasts: [silent(...READ)],
      starts: [
        {
          from: coshh("12(3)(a)"),
          kind: "says",
          words: { en: "The work or how it’s done changes a lot" },
        },
      ],
      who: { en: "Whoever could touch blood or body fluids" },
    },
    {
      again: [silent(SHARPS, SHARPS_NORTHERN_IRELAND)],
      first: [silent(SHARPS, SHARPS_NORTHERN_IRELAND)],
      from: sharps("2", "6(4)"),
      holds: [silent(SHARPS, SHARPS_NORTHERN_IRELAND)],
      id: "sharps-users",
      lasts: [silent(SHARPS, SHARPS_NORTHERN_IRELAND)],
      starts: [silent(SHARPS, SHARPS_NORTHERN_IRELAND)],
      who: { en: "In health care, whoever could be pricked by a needle or another sharp" },
    },
  ],
  id: "gb-blood",
  languages: ["en"],
  name: { en: "Blood and needles" },
  online: [silent(...READ)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "bloodAndNeedles",
  texts: [...READ, BIOLOGICAL_AGENTS, HSE_SHARPS, ...SAFETY_COST_TEXTS],
  who: {
    from: [
      ...coshh("12(1)"),
      ...sharps("2", "3(1)"),
      { article: "Residential care homes", text: HSE_SHARPS.id },
    ],
    leavesOut: [
      {
        from: [{ article: "Residential care homes", text: HSE_SHARPS.id }],
        words: { en: "A home that only gives residential care, from the rules on needles" },
      },
    ],
    words: {
      en: "Every company where somebody could catch something from blood or body fluids at work. Health care, whoever works there under contract, and nursing homes have rules of their own on needles too.",
    },
  },
  work: ["bloodOrGerms", "healthCare"],
});
