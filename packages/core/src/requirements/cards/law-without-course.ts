import { type LawWithoutCourse } from "../requirement-contract";

type Unclaimed = "basis" | "check" | "needs" | "notice" | "offeredIn";

/** A law we have no course for. What a screen says of it is never filled in here: each card says it, or that we haven't read it. */
export function describeLaw(
  law: Omit<LawWithoutCourse, Unclaimed> & Partial<Pick<LawWithoutCourse, Unclaimed>>,
): LawWithoutCourse {
  return { basis: "law", check: [], needs: [], notice: [], offeredIn: [], ...law };
}
