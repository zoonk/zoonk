import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted, useFormatter } from "next-intl";
import { SubscribeInvite } from "./subscribe-invite";

/** People as a company that doesn't subscribe reads them: how many. */
export function CountedPeople({
  isOwner,
  recentLearners,
}: {
  isOwner: boolean;
  recentLearners: number;
}) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <div className="max-w-column flex flex-col gap-9">
      <div className="flex flex-col gap-1">
        <BigQuantity>{format.number(recentLearners)}</BigQuantity>
        <span className="text-muted-foreground text-sm">
          {t(
            "{people, plural, =0 {learners in the last 7 days} one {learner in the last 7 days} other {learners in the last 7 days}}",
            { people: recentLearners },
          )}
        </span>
      </div>
      <SubscribeInvite isOwner={isOwner} />
    </div>
  );
}
