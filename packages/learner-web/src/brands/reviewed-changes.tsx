import {
  type BrandChangeReview,
  type ReviewedChange,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { ChangeReview } from "@zoonk/review/change-review";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { getExtracted } from "next-intl/server";
import { getReviewWords } from "./review-words";

/** What the review is about now: the decision it waits for, or what came of it. */
export async function getReviewTitle({
  canApprove,
  changes,
  finishing,
  undone,
  waitingIds,
}: Pick<BrandChangeReview, "canApprove" | "changes" | "finishing" | "undone" | "waitingIds">) {
  const t = await getExtracted();
  const statuses = new Set(changes.map((change) => change.status));
  const count = changes.length;

  if (undone) {
    return t("{count, plural, one {This change was undone} other {These changes were undone}}", {
      count,
    });
  }

  if (waitingIds.length > 0 || finishing) {
    return canApprove
      ? t("{count, plural, one {Publish this change?} other {Publish these # changes?}}", { count })
      : t("{count, plural, one {Waiting for approval} other {# changes waiting for approval}}", {
          count,
        });
  }

  if (changes.some((change) => change.status === "proposed" && change.media === "waiting")) {
    return t("Drawing the pictures");
  }

  if (statuses.size === 1) {
    if (statuses.has("applied")) {
      return t("{count, plural, one {Change published} other {# changes published}}", { count });
    }

    if (statuses.has("withdrawn")) {
      return t(
        "{count, plural, one {This change was taken back} other {These changes were taken back}}",
        { count },
      );
    }

    if (statuses.has("rejected")) {
      return t(
        "{count, plural, one {This change was turned down} other {These changes were turned down}}",
        { count },
      );
    }
  }

  return t("Not everything was published");
}

export async function ProposedBy({ proposer, via }: Pick<BrandChangeReview, "proposer" | "via">) {
  const t = await getExtracted();

  if (!proposer) {
    return null;
  }

  const { name } = proposer;

  return (
    <div className="flex items-center gap-3 text-sm">
      <PersonAvatar person={proposer} size="default" />
      <span className="min-w-0 wrap-anywhere">
        {via
          ? t("Proposed by {name} via {tool}", { name, tool: via })
          : t("Proposed by {name}", { name })}
      </span>
    </div>
  );
}

async function ChangeStatus({ status }: Pick<ReviewedChange, "status">) {
  const t = await getExtracted();

  const words: Partial<Record<typeof status, string>> = {
    applied: t("Published"),
    rejected: t("Turned down"),
    stale: t("Someone changed this in the meantime, so it wasn’t published. Ask for it again."),
    withdrawn: t("Taken back"),
  };

  return words[status] ? <p className="text-muted-foreground text-sm">{words[status]}</p> : null;
}

/** Each change as people will see it, and what came of it when they didn't all end the same way. */
export async function ReviewedChanges({ changes }: Pick<BrandChangeReview, "changes">) {
  const words = await getReviewWords();
  const isMixed = new Set(changes.map((change) => change.status)).size > 1;

  return changes.map((change) => (
    <div className="flex flex-col gap-2" key={change.id}>
      <ChangeReview change={change} words={words} />
      {(isMixed || change.status === "stale") && <ChangeStatus status={change.status} />}
    </div>
  ));
}
