import { type WorkNeed } from "../../work/work-facts";

/**
 * All a company hears of what's left of something somebody began. `sheet`: only the paper to sign by hand.
 * `signature`: only signatures. `lessons` and `practice` are for whoever was taught it in a room: what that course
 * still has on a screen.
 */
export const WHATS_LEFT = ["lessons", "practice", "sheet", "signature"] as const;

export type WhatsLeft = (typeof WHATS_LEFT)[number];

const SIGNING: ReadonlySet<WorkNeed> = new Set(["signature", "signedSheet"]);

/**
 * Somebody who learns by themselves has only signatures said of them, which the company asked for. For whoever was
 * taught in a room, the word is the course's and never theirs: a class leaves the lessons of a law's course, and only
 * the practice of the company's own. "The test" would tell the company they had done every lesson.
 */
export function toWhatsLeft(
  needs: readonly WorkNeed[],
  { isLaw, wasTaught }: { isLaw: boolean; wasTaught: boolean },
): WhatsLeft | null {
  if (needs.length === 0) {
    return null;
  }

  if (needs.every((need) => SIGNING.has(need))) {
    return needs.includes("signature") ? "signature" : "sheet";
  }

  if (!wasTaught) {
    return null;
  }

  return isLaw ? "lessons" : "practice";
}
