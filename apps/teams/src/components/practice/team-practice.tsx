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
import { GiveSituation } from "./give-situation";

type Team = Extract<Awaited<ReturnType<typeof getTeamPractice>>, { status: "ready" }>["data"];

async function PracticedList({
  company,
  situations,
  today,
}: Pick<Team, "situations"> & { company: string; today: Date }) {
  const t = await getExtracted();

  return (
    situations.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Title over the conversations a team practiced, never how each person did.",
            message: "Your team has practiced",
          })}
        </PageSectionTitle>
        <ListGroup>
          {situations.map(({ done, given, id, title }) => (
            <ListRow className="items-center" key={id}>
              <ListRowContent>
                <ListRowTitle>{title}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>
                <Meter as="span" className="hidden w-28 sm:block">
                  <MeterFill as="span" className="bg-success" share={done / given} />
                </Meter>
                {t("{done} of {given}", { done: String(done), given: String(given) })}
              </ListRowTrailing>
              <GiveSituation company={company} situation={{ id, title }} size="sm" today={today} />
            </ListRow>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

export async function TeamPractice({ company }: { company: string }) {
  const found = await getTeamPractice(company);

  return (
    found.status === "ready" && (
      <PracticedList
        company={company}
        situations={found.data.situations}
        today={found.data.today}
      />
    )
  );
}
