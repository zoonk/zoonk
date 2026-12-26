import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { UNITED_KINGDOM } from "./places";
import { SECURITY_ACT, SECURITY_APPLY, SECURITY_LICENCES, SECURITY_TRAINING } from "./texts/guards";

const licences = (article: string) => ({ article, text: SECURITY_LICENCES.id });
const training = (article: string) => ({ article, text: SECURITY_TRAINING.id });

export const gbGuards: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [training("Before you apply")],
      id: "qualification",
      who: { en: "A training school approved for it" },
      words: { en: "The qualification for their kind of licence" },
    },
    {
      by: "person",
      from: [training("First aid")],
      id: "first-aid",
      who: { en: "A first aid school" },
      words: { en: "First aid, before that course starts" },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: [training("First aid")],
      kind: "says",
      words: { en: "A first aid qualification, good for at least another 12 months" },
    },
  ],
  cost: [
    {
      from: [{ article: "3(1)", text: SECURITY_ACT.id }],
      kind: "says",
      words: { en: "Working without the licence is an offence" },
    },
  ],
  groups: [
    {
      again: [
        {
          from: [
            training("Renewing"),
            { article: "How long a licence lasts", text: SECURITY_APPLY.id },
          ],
          kind: "says",
          months: 36,
          words: { en: "A refresher qualification, to renew the licence every 3 years." },
        },
      ],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "3(1)", text: SECURITY_ACT.id }, training("Before you apply")],
          kind: "says",
          limits: [{ days: 0 }],
          words: { en: "Before they work as a guard: they need the licence first." },
        },
      ],
      from: [
        licences("When you need an SIA licence"),
        licences("If you will be working ‘in-house’"),
      ],
      holds: [
        {
          from: [{ article: "How long a licence lasts", text: SECURITY_APPLY.id }],
          kind: "says",
          months: 36,
          words: { en: "The licence, 3 years." },
        },
      ],
      id: "guards",
      lasts: [NOT_READ],
      reaches: [{ does: ["guards", "nightlife"], is: { guardsNeedLicence: true } }],
      starts: [silent(SECURITY_TRAINING)],
      who: { en: "Guards who work for other companies, and door staff where alcohol is sold" },
    },
  ],
  id: "gb-guards",
  languages: ["en"],
  name: { en: "Guards and door staff" },
  online: [NOT_READ],
  places: UNITED_KINGDOM,
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "guarding",
  texts: [SECURITY_LICENCES, SECURITY_TRAINING, SECURITY_APPLY, SECURITY_ACT],
  who: {
    from: [licences("When you need an SIA licence"), licences("If you will be working ‘in-house’")],
    words: {
      en: "Companies that guard other companies’ places, and places that sell alcohol and have door staff. A guard you employ yourself, for your own place, usually needs no licence.",
    },
  },
});
