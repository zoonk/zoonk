import { getTeamPractice } from "@/lib/my-practice";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { getExtracted } from "next-intl/server";

type Team = Extract<Awaited<ReturnType<typeof getTeamPractice>>, { status: "ready" }>["data"];

async function PracticedList({ situations }: Pick<Team, "situations">) {
  const t = await getExtracted();

  return (
    situations.length > 0 && (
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
    )
  );
}

function HardTopic({
  place,
  topic: { goal, title },
}: {
  place: number;
  topic: Team["hard"][number]["topics"][number];
}) {
  return (
    <li>
      <ListRow>
        <ListRowLeading className="text-muted-foreground font-mono text-xs">{place}</ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{goal}</ListRowTitle>
          <ListRowDescription>{title}</ListRowDescription>
        </ListRowContent>
      </ListRow>
    </li>
  );
}

/** For whoever leads a team: how many have practiced what they were given, and what's hard. */
export async function TeamPractice({ company }: { company: string }) {
  const [t, found] = await Promise.all([getExtracted(), getTeamPractice(company)]);
  const { hard, situations } = found.status === "ready" ? found.data : { hard: [], situations: [] };

  if (situations.length === 0 && hard.length === 0) {
    return null;
  }

  return (
    <>
      <PracticedList situations={situations} />
      {hard.map(({ group, topics }) => (
        <PageSection key={group}>
          <PageSectionHeader>
            <PageSectionTitle>{t("Hard for {team}", { team: group })}</PageSectionTitle>
            <PageSectionDetail>{t("New on Mondays")}</PageSectionDetail>
          </PageSectionHeader>
          <ListGroup as="ol">
            {topics.map((topic, index) => (
              <HardTopic key={topic.title + topic.goal} place={index + 1} topic={topic} />
            ))}
          </ListGroup>
        </PageSection>
      ))}
    </>
  );
}
