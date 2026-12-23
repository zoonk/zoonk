import { type ProblemSummary } from "@zoonk/core/brands/problems/list-brand-problems";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { countAsks } from "../page/asked-count";
import { useRoughNumber } from "../page/rough-count";

/** Problems no course answers yet, the most asked first. */
export function PeopleAskFor({ problems }: { problems: ProblemSummary[] }) {
  const t = useExtracted();
  const toNumber = useRoughNumber();

  return problems.length > 0 ? (
    <PageSection>
      <PageSectionTitle>{t("People keep asking about")}</PageSectionTitle>
      <ListGroup>
        {problems.map((problem) => (
          <ListRowLink href={`/dashboard/problems/${problem.id}`} key={problem.id}>
            <ListRowContent>
              <ListRowTitle lang={problem.language}>{problem.title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{toNumber(countAsks(problem))}</ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  ) : null;
}
