import { type SeenPlan } from "@zoonk/core/schools/teaching/see-plan";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** What whoever reads the plans and its teacher wrote to each other, over the plan it's about. */
export function ReviewTalk({
  isWaiting,
  review: { changedSince, state, words },
}: {
  /** A change is asked for, and it's whoever is reading who makes it. */
  isWaiting: boolean;
  review: NonNullable<SeenPlan["review"]>;
}) {
  const t = useExtracted();

  if (state !== "approved" && words.length === 0) {
    return null;
  }

  return (
    <section
      className={cn(
        "max-w-column flex flex-col gap-3 rounded-xl p-5",
        isWaiting ? "bg-kind-review/15" : "bg-muted/60",
      )}
      data-slot="review-talk"
    >
      {words.map(({ at, by, text }) => (
        <p className="flex flex-col text-base leading-6" key={at}>
          <b className="font-medium">{by}</b>
          <span className="whitespace-pre-line">{text}</span>
        </p>
      ))}
      {state === "approved" && (
        <p className="flex items-center gap-2 text-base font-medium">
          <DoneMark />
          {changedSince
            ? t({
                description: "A plan was approved and its teacher changed it after that.",
                message: "Read, and changed since",
              })
            : t({ description: "Someone read this plan and it's fine.", message: "Looks good" })}
        </p>
      )}
    </section>
  );
}
