import { type NeededHelp } from "@zoonk/core/brands/people/list-brand-people";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BarList } from "@zoonk/ui/components/bar-list";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted, useFormatter } from "next-intl";
import { useRoughNumber } from "./rough-count";
import { SubscribeInvite } from "./subscribe-invite";

/** People as a company that doesn't subscribe reads them: how many, and what they need. */
export function CountedPeople({
  isOwner,
  problems,
  recentLearners,
}: {
  isOwner: boolean;
  problems: NeededHelp[];
  recentLearners: number;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const toNumber = useRoughNumber();

  return (
    <>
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
        {problems.length > 0 && (
          <PageSection>
            <PageSectionTitle>{t("What they need help with")}</PageSectionTitle>
            <BarList
              rows={problems.map((problem) => ({
                display: toNumber(problem.people),
                key: problem.id,
                name: problem.title,
                value: problem.people,
              }))}
            />
          </PageSection>
        )}
      </div>
      <SubscribeInvite isMain isOwner={isOwner} />
    </>
  );
}
