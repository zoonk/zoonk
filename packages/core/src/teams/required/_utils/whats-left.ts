import { type WorkNeed } from "../../work/work-facts";

/**
 * All a company hears of what's left of something somebody began. `sheet`: only the paper to sign by hand.
 * `signature`: only signatures. `onScreen`: it was taught to them in a room, and the rest is theirs to do here.
 */
export const WHATS_LEFT = ["onScreen", "sheet", "signature"] as const;

export type WhatsLeft = (typeof WHATS_LEFT)[number];

const SIGNING: ReadonlySet<WorkNeed> = new Set(["signature", "signedSheet"]);

/**
 * Somebody who learns by themselves has only signatures said of them, which the company asked for. Of somebody taught
 * in a room it never says which part is left: "the test" would tell the company they had done every lesson.
 */
export function toWhatsLeft(
  needs: readonly WorkNeed[],
  { wasTaught }: { wasTaught: boolean },
): WhatsLeft | null {
  if (needs.length === 0) {
    return null;
  }

  if (needs.every((need) => SIGNING.has(need))) {
    return needs.includes("signature") ? "signature" : "sheet";
  }

  return wasTaught ? "onScreen" : null;
}
