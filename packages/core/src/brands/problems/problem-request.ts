import { type UnderstoodBrandNeed } from "@zoonk/ai/tasks/brands/understand-brand-need";
import { type OnboardingDraft } from "@zoonk/db";
import { type LibraryProvenance } from "../../library/_utils/library-rows";
import { type ProblemIdentityRequest } from "../../library/identity/_utils/identity-requests";

export type RequestReading = {
  fileLine: string | null;
  isPersonal: boolean;
  need: Pick<UnderstoodBrandNeed, "outcome" | "searchTerms" | "summary" | "title">;
  organizationId: string;
  /** The company's problem the reading recognized this need as; null when it saw none. */
  problemId: string | null;
  products: { line: string; productId: string }[];
  provenance: LibraryProvenance;
};

/** Null when nothing is shared: an unread request, or one only this person could have. */
export function toProblemRequest({
  draft,
  reading,
}: {
  draft: Pick<OnboardingDraft, "language">;
  reading: RequestReading;
}): ProblemIdentityRequest | null {
  const { isPersonal, need, organizationId } = reading;
  const asks = need.outcome === "helps" || need.outcome === "beyond";

  return asks && !isPersonal
    ? {
        kind: "problem",
        language: draft.language,
        organizationId,
        summary: need.summary,
        title: need.title,
      }
    : null;
}
