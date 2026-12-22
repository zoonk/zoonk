import {
  type ProblemList,
  type ProblemSummary,
} from "@zoonk/core/brands/problems/list-brand-problems";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { countAsks, useAskedLabel } from "./asked-count";
import { ListPages } from "./list-pages";

function ProblemRow({
  most,
  problem,
  showsLanguage,
  waiting,
}: {
  most: number;
  problem: ProblemSummary;
  showsLanguage: boolean;
  waiting: boolean;
}) {
  const asked = useAskedLabel(problem);

  return (
    <ListRowLink href={`/dashboard/problems/${problem.id}`}>
      {showsLanguage && (
        <ListRowLeading>
          <LanguageFlag className="w-5" language={problem.language} />
        </ListRowLeading>
      )}
      <ListRowContent>
        <ListRowTitle>{problem.title}</ListRowTitle>
      </ListRowContent>
      <Meter as="span" className="h-2 w-20 shrink-0 self-center bg-transparent sm:w-48 lg:w-80">
        <MeterFill
          as="span"
          className={waiting ? "bg-success" : "bg-foreground/15"}
          share={countAsks(problem) / most}
        />
      </Meter>
      <ListRowTrailing className="min-w-6 justify-end">
        <span aria-hidden="true">{countAsks(problem)}</span>
        <span className="sr-only">{asked}</span>
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** Problems of one kind with how often each came up, their bars on the scale `most` sets. */
export function ProblemGroup({
  list,
  most,
  showsLanguage,
  title,
  toHref,
  waiting = false,
}: {
  list: ProblemList;
  most: number;
  showsLanguage: boolean;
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
          <ProblemRow
            key={problem.id}
            most={most}
            problem={problem}
            showsLanguage={showsLanguage}
            waiting={waiting}
          />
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
