import { type PersonSummary } from "@zoonk/core/people/public/contract";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { PeopleGrid } from "./people-list";

/** Whom the company confirmed in this job, for whoever wants to see where it leads. */
export function OpeningPeople({ people }: { people: readonly PersonSummary[] }) {
  const t = useExtracted();

  return (
    people.length > 0 && (
      <PageSection className="gap-5">
        <PageSectionTitle className="text-section">
          {t({
            description: "On a company's job, over the people who have that job there now.",
            message: "People who do it",
          })}
        </PageSectionTitle>
        <PeopleGrid people={people} />
      </PageSection>
    )
  );
}
