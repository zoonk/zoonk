import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";
import { firstCallPt } from "./pt/first-call";
import { hardFeedbackPt } from "./pt/hard-feedback";
import { noToARaisePt } from "./pt/no-to-a-raise";
import { refundAfter45DaysPt } from "./pt/refund-after-45-days";
import { sofaArrivedTornPt } from "./pt/sofa-arrived-torn";
import { strangersAddressPt } from "./pt/strangers-address";
import { toldAboutHarassmentPt } from "./pt/told-about-harassment";
import { tooExpensivePt } from "./pt/too-expensive";

/** Our ready conversations in Portuguese, by their id: the same moment, with people and prices from Brazil. */
export const IN_PORTUGUESE: Readonly<Record<string, PracticePage>> = {
  "first-call": firstCallPt,
  "hard-feedback": hardFeedbackPt,
  "no-to-a-raise": noToARaisePt,
  "refund-after-45-days": refundAfter45DaysPt,
  "sofa-arrived-torn": sofaArrivedTornPt,
  "strangers-address": strangersAddressPt,
  "told-about-harassment": toldAboutHarassmentPt,
  "too-expensive": tooExpensivePt,
};
