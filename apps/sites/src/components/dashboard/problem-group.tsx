import {
  type ProblemList,
  type ProblemSummary,
} from "@zoonk/core/brands/problems/list-brand-problems";
import { countAsks, useAskedLabel } from "@zoonk/dashboard/page/asked-count";
import { ListPages } from "@zoonk/dashboard/page/list-pages";
import { useRoughNumber } from "@zoonk/dashboard/page/rough-count";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

function ProblemRow({
  most,
  problem,
  waiting,
}: {
  most: number | null;
  problem: ProblemSummary;
  waiting: boolean;
}) {
  const asked = useAskedLabel(problem);
  const toNumber = useRoughNumber();

  return (
    <ListRowLink href={`/dashboard/problems/${problem.id}`}>
      <ListRowContent>
        <ListRowTitle lang={problem.language}>{problem.title}</ListRowTitle>
      </ListRowContent>
      {most !== null && (
        <Meter as="span" className="h-2 w-20 shrink-0 self-center bg-transparent sm:w-48 lg:w-80">
          <MeterFill
            as="span"
            className={waiting ? "bg-success" : "bg-foreground/15"}
            share={countAsks(problem) / most}
          />
        </Meter>
      )}
      <ListRowTrailing className="min-w-8 justify-end">
        <span aria-hidden="true">{toNumber(countAsks(problem))}</span>
        <span className="sr-only">{asked}</span>
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** Problems of one kind with how often each came up, their bars on the scale `most` sets: null with nothing to compare. */
export function ProblemGroup({
  list,
  most,
  title,
  toHref,
  waiting = false,
}: {
  list: ProblemList;
  most: number | null;
  title: string;
  toHref: (page: number) => string;
  waiting?: boolean;
}) {
  const t = useExtracted();

  if (list.problems.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>
        {list.problems.map((problem) => (
          <ProblemRow key={problem.id} most={most} problem={problem} waiting={waiting} />
        ))}
      </ListGroup>
      <ListPages
        label={t("Pages of “{title}”", { title })}
        page={list.page}
        pages={list.pages}
        toHref={toHref}
      />
    </PageSection>
  );
}
