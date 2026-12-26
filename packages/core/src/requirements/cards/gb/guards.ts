import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { UNITED_KINGDOM } from "./places";
import {
  SECURITY_ACT,
  SECURITY_APPLY,
  SECURITY_LICENCES,
  SECURITY_RENEWAL,
  SECURITY_TRAINING,
} from "./texts/guards";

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
      from: [training("First aid"), { article: "First aid", text: SECURITY_RENEWAL.id }],
      kind: "says",
      words: {
        en: "Emergency first aid at work, or the same elsewhere, good for at least another 12 months",
      },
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
      /** It counts from the licence, never from a course, which only `starts` can say. */
      again: [NOT_READ],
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
      holds: [NOT_READ],
      id: "guards",
      lasts: [NOT_READ],
      reaches: [{ does: ["guards", "nightlife"], is: { guardsNeedLicence: true } }],
      starts: [
        {
          from: [
            training("Renewing"),
            { article: "How long a licence lasts", text: SECURITY_APPLY.id },
          ],
          kind: "says",
          words: { en: "Their licence is about to run out, 3 years after it started: a refresher" },
        },
        {
          from: [training("Out of date")],
          kind: "says",
          words: { en: "It ran out more than 3 years ago: the whole qualification again" },
        },
      ],
      who: { en: "Guards who work for other companies, and door staff" },
    },
  ],
  id: "gb-guards",
  languages: ["en"],
  name: { en: "Guards and door staff" },
  online: [NOT_READ],
  places: UNITED_KINGDOM,
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "guarding",
  texts: [SECURITY_LICENCES, SECURITY_TRAINING, SECURITY_RENEWAL, SECURITY_APPLY, SECURITY_ACT],
  who: {
    from: [
      licences("When you need an SIA licence"),
      licences("If you will be working ‘in-house’"),
      licences("Door supervision"),
    ],
    words: {
      en: "Companies that guard other companies’ places, and places with door staff where people drink or watch a show, such as a pub or a cinema. A guard you employ yourself anywhere else, in a shop for example, usually needs no licence.",
    },
  },
});
