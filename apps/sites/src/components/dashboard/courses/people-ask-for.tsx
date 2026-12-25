import { type ProblemSummary } from "@zoonk/core/brands/problems/list-brand-problems";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { ProblemRow } from "../problem-group";

/** Problems no course answers yet, the most asked first. */
export function PeopleAskFor({ problems }: { problems: ProblemSummary[] }) {
  const t = useExtracted();

  return problems.length > 0 ? (
    <PageSection>
      <PageSectionTitle>{t("People keep asking about")}</PageSectionTitle>
      <ListGroup>
        {problems.map((problem) => (
          <ProblemRow key={problem.id} most={null} problem={problem} waiting={false} />
        ))}
      </ListGroup>
    </PageSection>
  ) : null;
}
