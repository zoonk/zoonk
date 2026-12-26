import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import { HSE_VIBRATION, VIBRATION, VIBRATION_NORTHERN_IRELAND } from "./texts/hazards";

const regulation = inBoth(VIBRATION, VIBRATION_NORTHERN_IRELAND);
const READ = [VIBRATION, VIBRATION_NORTHERN_IRELAND];

export const gbVibration: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: regulation("8(2)"),
      id: "signs",
      words: {
        en: "The first signs that vibration is hurting your hands or back, who to tell, and the health checks you can have",
      },
    },
    {
      by: "person",
      from: regulation("8(2)"),
      id: "working",
      who: { en: "Somebody who knows the tools" },
      words: { en: "Using each tool so it shakes you less, and for how long at most" },
    },
  ],
  asksMore: silent(...READ),
  before: [
    {
      from: regulation("8(2)"),
      kind: "says",
      words: { en: "Your look at the risks: what you found is part of the training" },
    },
  ],
  cost: SAFETY_COST,
  groups: [
    {
      again: [silent(...READ)],
      first: [silent(...READ)],
      from: regulation("8(1)"),
      holds: [silent(...READ)],
      id: "exposed",
      lasts: [silent(...READ)],
      reaches: [{ does: ["vibration"] }],
      starts: [
        {
          from: regulation("8(3)"),
          kind: "says",
          words: { en: "The work or how it’s done changes" },
        },
      ],
      who: { en: "Whoever uses tools or machines that shake" },
    },
  ],
  id: "gb-vibration",
  languages: ["en"],
  name: { en: "Tools and machines that shake" },
  online: [silent(...READ)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "vibration",
  texts: [...READ, HSE_VIBRATION, ...SAFETY_COST_TEXTS],
  who: {
    from: [...regulation("8(1)"), { article: "How long is too long", text: HSE_VIBRATION.id }],
    words: {
      en: "Every company where it could hurt somebody. The safety agency’s rough measure is 15 minutes a day with a hammer drill or a breaker, or an hour with a grinder, a sander or a mower. Driving on rough ground can count too.",
    },
  },
});
