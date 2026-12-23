import { getBrandAmounts } from "@zoonk/brand-prices/amounts";
import { useBrandPriceLines } from "@zoonk/brand-prices/price-lines";
import {
  type BrandChangeReview,
  type NewMedia,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ChangesReview } from "@zoonk/review/changes-review";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { formatPrice } from "@zoonk/utils/currency";
import { getExtracted } from "next-intl/server";
import { getAppLocale } from "../i18n/locale";
import { PriceRows } from "./price-rows";
import { getReviewWords } from "./review-words";

/** While some wait, one a newer change took the place of has nothing left to decide. */
function listShown({
  changes,
  finishing,
  waitingIds,
}: Pick<BrandChangeReview, "changes" | "finishing" | "waitingIds">) {
  return waitingIds.length > 0 || finishing
    ? changes.filter((change) => change.status !== "withdrawn")
    : changes;
}

/** Someone said yes to its pictures or audio, and they aren't here yet. */
export function isMakingMedia({ changes }: Pick<BrandChangeReview, "changes">): boolean {
  return changes.some((change) => change.status === "proposed" && change.media === "waiting");
}

async function getQuestion(changes: BrandChangeReview["changes"]) {
  const t = await getExtracted();
  const items = changes.flatMap((change) => change.items);
  const release = items.find((item) => item.kind === "release");
  const count = changes.length;

  if (release) {
    return t("Update your course to {release}?", { release: release.name });
  }

  return items.every((item) => item.kind === "rewrite")
    ? t("{count, plural, one {Write this lesson again?} other {Write # lessons again?}}", { count })
    : t("{count, plural, one {Publish this change?} other {Publish these # changes?}}", { count });
}

/** What a tool asked for and nobody said yes to making. */
export function listNeeded({ changes }: Pick<BrandChangeReview, "changes">): NewMedia[] {
  return changes.flatMap(({ media, newMedia }) =>
    media === "needed" ? newMedia.filter(({ url }) => url === null) : [],
  );
}

/** What a tool's proposal needs made before anyone can approve it. */
async function getNeedsTitle(needs: readonly NewMedia[]) {
  const t = await getExtracted();

  return needs.every(({ kind }) => kind === "picture")
    ? t("{count, plural, one {This needs a new picture} other {This needs # new pictures}}", {
        count: needs.length,
      })
    : t("This needs new pictures or recordings");
}

/** What the review is about now: the decision it waits for, or what came of it. */
export async function getReviewTitle({
  canApprove,
  costCents,
  finishing,
  undone,
  waitingIds,
  ...review
}: Pick<
  BrandChangeReview,
  "canApprove" | "changes" | "costCents" | "finishing" | "undone" | "waitingIds"
>) {
  const t = await getExtracted();
  const changes = listShown({ ...review, finishing, waitingIds });
  const statuses = new Set(changes.map((change) => change.status));
  const count = changes.length;

  if (undone) {
    return t("{count, plural, one {This change was undone} other {These changes were undone}}", {
      count,
    });
  }

  if (waitingIds.length > 0 || finishing) {
    return canApprove
      ? getQuestion(changes)
      : t("{count, plural, one {Waiting for approval} other {# changes waiting for approval}}", {
          count,
        });
  }

  const needs = listNeeded(review);

  if (needs.length > 0) {
    return canApprove
      ? getNeedsTitle(needs)
      : t("{count, plural, one {Waiting for approval} other {# changes waiting for approval}}", {
          count,
        });
  }

  if (isMakingMedia(review)) {
    return t("Drawing the pictures");
  }

  if (statuses.size === 1) {
    if (statuses.has("applied") && costCents > 0) {
      return t("Approved. The new lessons are on their way");
    }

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

/** Why these changes are asked for, when someone or something said. */
export async function ReviewReason({ cause, reason }: Pick<BrandChangeReview, "cause" | "reason">) {
  const t = await getExtracted();
  const words = cause === "teamDocument" ? t("One of your team’s documents changed.") : reason;
  return words ? <p className="wrap-anywhere">{words}</p> : null;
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

/** One outcome for all is the title's to say. */
async function getOutcomes(changes: BrandChangeReview["changes"]) {
  const t = await getExtracted();

  const stale = t(
    "Someone changed this in the meantime, so it wasn’t published. Ask for it again.",
  );

  return new Set(changes.map((change) => change.status)).size > 1
    ? { applied: t("Published"), rejected: t("Turned down"), stale, withdrawn: t("Taken back") }
    : { stale };
}

async function LimitNote() {
  const t = await getExtracted();

  return t({
    description:
      "Beside a change whose new lessons or pictures go on the company's bill. “This” is that change's work.",
    message:
      "Your monthly limit is full, so this waits until you raise it or your next billing month starts.",
  });
}

/** What saying yes adds to the bill, while someone can still say no. */
async function Cost({ cents, limitReached }: { cents: number; limitReached: boolean }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <p>
      {t("About {price} of AI usage, on your company’s bill.", {
        price: formatPrice(cents, "usd", locale),
      })}
      {limitReached && (
        <span className="block">
          <LimitNote />
        </span>
      )}
    </p>
  );
}

/** What the lessons a change brings cost: our AI's work on them, and each one someone finishes. */
function NewLessonPrices({ aiCents }: { aiCents: number }) {
  const locale = useAppLocale();
  const { ai, lesson } = useBrandPriceLines(locale, { ...getBrandAmounts(), newLessonAi: aiCents });

  return (
    <PriceRows
      large
      rows={[
        { amount: aiCents === 0 ? formatPrice(0, "usd", locale) : ai.price, name: ai.name },
        { amount: lesson.price, name: lesson.name, note: lesson.note },
      ]}
    />
  );
}

/** Each change as people will see it, and what came of it when they didn't all end the same way. */
export async function ReviewedChanges(review: BrandChangeReview) {
  const { costCents, limitReached, mediaCents, newLessonsCents, waitingIds } = review;
  const changes = listShown(review);
  const [words, notes] = await Promise.all([getReviewWords(), getOutcomes(changes)]);

  return (
    <>
      <ChangesReview changes={changes} notes={notes} words={words} />
      {costCents > 0 && waitingIds.length > 0 && (
        <Cost cents={costCents} limitReached={limitReached} />
      )}
      {newLessonsCents !== null && <NewLessonPrices aiCents={newLessonsCents} />}
      {newLessonsCents === null && mediaCents > 0 && (
        <Cost cents={mediaCents} limitReached={limitReached} />
      )}
      {newLessonsCents !== null && mediaCents > 0 && limitReached && (
        <p>
          <LimitNote />
        </p>
      )}
    </>
  );
}
