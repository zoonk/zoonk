import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { NORTHERN_IRELAND } from "./places";
import { NORTHERN_IRISH_SAFETY_COST } from "./safety-cost";
import { FIRST_AID_NORTHERN_IRELAND, HSENI_FIRST_AID } from "./texts/first-aid";
import { HSENI_TRAINING, SAFETY_ORDER_NORTHERN_IRELAND } from "./texts/safety";

const regulation = (article: string) => ({ article, text: FIRST_AID_NORTHERN_IRELAND.id });
const FIRST_AIDER = { article: "What is a first-aider?", text: HSENI_FIRST_AID.id };
const IN_CHARGE = { article: "What is an appointed person?", text: HSENI_FIRST_AID.id };
const training = (article: string) => ({ article, text: HSENI_TRAINING.id });

export const gbFirstAidNorthernIreland: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [regulation("3(2)"), FIRST_AIDER, training("Who should deliver the training?")],
      id: "course",
      who: { en: "A first aid school. The safety agency there says it can’t be your own people" },
      words: {
        en: "First aid at work, the shorter course for emergencies, or another one that fits what your workplace needs",
      },
    },
    {
      by: "company",
      from: [IN_CHARGE],
      id: "assessment",
      todo: { en: "Work out what your workplace needs" },
      words: {
        en: "A look at what your workplace needs. When that’s no first-aider, somebody still has to be in charge of the kit and of calling for help",
      },
    },
    {
      by: "company",
      from: [regulation("4")],
      id: "tell-people",
      todo: { en: "Tell everybody who and where" },
      words: { en: "Telling everybody who the first-aiders are and where the kit is" },
    },
  ],
  asksMore: silent(FIRST_AID_NORTHERN_IRELAND),
  before: [
    {
      from: [FIRST_AIDER],
      kind: "says",
      words: { en: "Your look at what first aid your workplace needs: it says which course" },
    },
  ],
  cost: NORTHERN_IRISH_SAFETY_COST,
  groups: [
    {
      again: [
        {
          from: [training("When should I give refresher training?"), FIRST_AIDER],
          kind: "says",
          months: 36,
          words: {
            en: "Every 3 years, says the safety agency, or the certificate stops counting. It strongly recommends a refresher every year.",
          },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [regulation("3(2)")],
          kind: "says",
          limits: [{ days: 0 }],
          words: { en: "Before they count as a first-aider." },
        },
      ],
      from: [regulation("3(2)"), FIRST_AIDER],
      holds: [
        { from: [training("When should I give refresher training?")], kind: "says", months: 36 },
      ],
      id: "first-aider",
      lasts: [silent(FIRST_AID_NORTHERN_IRELAND, HSENI_FIRST_AID)],
      starts: [silent(FIRST_AID_NORTHERN_IRELAND, HSENI_FIRST_AID)],
      who: { en: "The people you choose as first-aiders" },
    },
  ],
  id: "gb-first-aid-northern-ireland",
  languages: ["en"],
  name: { en: "First aid in Northern Ireland" },
  online: [silent(FIRST_AID_NORTHERN_IRELAND, HSENI_FIRST_AID)],
  places: [NORTHERN_IRELAND],
  proof: {
    keepFor: [silent(FIRST_AID_NORTHERN_IRELAND, HSENI_FIRST_AID)],
    keeps: [silent(FIRST_AID_NORTHERN_IRELAND, HSENI_FIRST_AID)],
  },
  subject: "firstAid",
  texts: [
    FIRST_AID_NORTHERN_IRELAND,
    HSENI_FIRST_AID,
    HSENI_TRAINING,
    SAFETY_ORDER_NORTHERN_IRELAND,
  ],
  who: {
    from: [regulation("3(2)"), IN_CHARGE],
    line: [{ words: { en: "Where your look at first aid says you need trained people" } }],
    words: {
      en: "Every employer has to look at what first aid its workplace needs. A small, low-risk one may only need somebody in charge of the kit and of calling for help, who needs no training. We read the regulations as they were first made, and the safety agency’s page of today.",
    },
  },
});
