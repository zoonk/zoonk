import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { ASBESTOS, ASBESTOS_NORTHERN_IRELAND } from "./new-texts";
import { UNITED_KINGDOM } from "./places";

export const gbAsbestos: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        { article: "10(1)", text: ASBESTOS.id },
        {
          article: "Training and information for work involving asbestos",
          text: ASBESTOS_NORTHERN_IRELAND.id,
        },
      ],
      id: "aware",
      words: { en: "Where asbestos hides, why it’s dangerous, and stopping before touching it" },
    },
    {
      by: "person",
      from: [{ article: "10(1)", text: ASBESTOS.id }],
      id: "work",
      who: { en: "A specialist trainer" },
      words: { en: "Working with it, for whoever has to" },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        {
          from: [
            { article: "10(1)", text: ASBESTOS.id },
            {
              article: "Training and information for work involving asbestos",
              text: ASBESTOS_NORTHERN_IRELAND.id,
            },
          ],
          kind: "says",
          months: "companySets",
        },
      ],
      first: [{ kind: "notRead" }],
      from: [
        { article: "10(1)", text: ASBESTOS.id },
        {
          article: "Training and information for work involving asbestos",
          text: ASBESTOS_NORTHERN_IRELAND.id,
        },
      ],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["buildingWork"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever could disturb it, and whoever supervises them" },
    },
  ],
  id: "gb-asbestos",
  languages: ["en"],
  name: { en: "Asbestos" },
  online: [{ kind: "notRead" }],
  places: UNITED_KINGDOM,
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "asbestos",
  texts: [ASBESTOS, ASBESTOS_NORTHERN_IRELAND],
  who: {
    from: [
      { article: "10(1)", text: ASBESTOS.id },
      {
        article: "Training and information for work involving asbestos",
        text: ASBESTOS_NORTHERN_IRELAND.id,
      },
    ],
    words: {
      en: "Companies that build, repair or fit things in older buildings, where asbestos may be in the walls, ceilings or pipes.",
    },
  },
});
