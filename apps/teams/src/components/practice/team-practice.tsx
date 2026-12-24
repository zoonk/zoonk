import { getTeamPractice } from "@/lib/my-practice";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { getExtracted } from "next-intl/server";

/** For whoever leads a team: how many have practiced what they were given. */
export async function TeamPractice({ company }: { company: string }) {
  const [t, found] = await Promise.all([getExtracted(), getTeamPractice(company)]);
  const situations = found.status === "ready" ? found.data.situations : [];

  if (situations.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Your team has practiced")}</PageSectionTitle>
      <ListGroup>
        {situations.map(({ done, given, id, title }) => (
          <ListRow key={id}>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              <Meter as="span" className="w-20 sm:w-28">
                <MeterFill as="span" className="bg-success" share={done / given} />
              </Meter>
              {t("{done} of {given}", { done: String(done), given: String(given) })}
            </ListRowTrailing>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
