import { endOutlineHold } from "@zoonk/core/brands/billing/waiting-hold";
import {
  type SkillOutlineAskRef,
  endSkillOutlineAsk,
} from "@zoonk/core/lookahead/skill-outline-ask";

/** What its company set aside for this ask alone ends first, since the ask can be made again at once. */
export async function endSkillOutlineAskStep({
  ask,
  holdId,
  isMade,
}: {
  ask: SkillOutlineAskRef;
  holdId?: string;
  isMade: boolean;
}): Promise<void> {
  "use step";

  if (holdId) {
    await endOutlineHold(holdId, { isMade });
  }

  await endSkillOutlineAsk(ask);
}
