import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";
import { firstCall } from "./first-call";
import { hardFeedback } from "./hard-feedback";
import { IN_PORTUGUESE } from "./in-portuguese";
import { noToARaise } from "./no-to-a-raise";
import { type ReadySituation } from "./ready-situation";
import { refundAfter45Days } from "./refund-after-45-days";
import { sofaArrivedTorn } from "./sofa-arrived-torn";
import { strangersAddress } from "./strangers-address";
import { toldAboutHarassment } from "./told-about-harassment";
import { tooExpensive } from "./too-expensive";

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

export function getReadyPage(
  { id, language, page }: ReadySituation,
  asked: string | undefined,
): { language: "en" | "pt"; page: PracticePage } {
  const inPortuguese = asked === "pt" ? IN_PORTUGUESE[id] : undefined;
  return inPortuguese ? { language: "pt", page: inPortuguese } : { language, page };
}
