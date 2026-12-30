import { type ProblemSummary } from "@zoonk/core/brands/problems/list-brand-problems";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { countAsks, useAskedLabel } from "../asked-count";
import { useRoughNumber } from "../rough-count";

function AskedRow({ problem }: { problem: ProblemSummary }) {
  const t = useExtracted();
  const asked = useAskedLabel(problem);
  const toNumber = useRoughNumber();
  const { id, language, title } = problem;

  return (
    <ListRow className="items-center">
      <ListRowLeading className="text-muted-foreground min-w-7 justify-end self-center font-mono text-xs tabular-nums">
        <span aria-hidden="true">{toNumber(countAsks(problem))}</span>
        <span className="sr-only">{asked}</span>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle lang={language}>
          <LearnLink className="hover:underline" href={`/dashboard/problems/${id}`}>
            {title}
          </LearnLink>
        </ListRowTitle>
      </ListRowContent>
      <LearnLink
        aria-label={t("Make a lesson on “{title}”", { title })}
        className={cn(buttonVariants({ size: "sm", variant: "outline" }), "shrink-0")}
        href={`/dashboard/lessons/new?${new URLSearchParams({ problem: id })}`}
      >
        {t({
          description: "Beside something people asked: starts a lesson that answers it.",
          message: "Make it",
        })}
      </LearnLink>
    </ListRow>
  );
}

/** What people asked that no lesson answers yet, each a press from being one. */
export function PeopleAsked({ problems }: { problems: readonly ProblemSummary[] }) {
  const t = useExtracted();

  return (
    problems.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("People asked")}</PageSectionTitle>
        <ListGroup>
          {problems.map((problem) => (
            <AskedRow key={problem.id} problem={problem} />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
