import { firstCall } from "./first-call";
import { hardFeedback } from "./hard-feedback";
import { noToARaise } from "./no-to-a-raise";
import { type ReadySituation } from "./ready-situation";
import { refundAfter45Days } from "./refund-after-45-days";
import { sofaArrivedTorn } from "./sofa-arrived-torn";
import { strangersAddress } from "./strangers-address";
import { toldAboutHarassment } from "./told-about-harassment";
import { tooExpensive } from "./too-expensive";

/** What a company can use from its first day, in the order its page lists them. */
export const READY_SITUATIONS: readonly ReadySituation[] = [
  sofaArrivedTorn,
  refundAfter45Days,
  strangersAddress,
  firstCall,
  tooExpensive,
  hardFeedback,
  noToARaise,
  toldAboutHarassment,
];
