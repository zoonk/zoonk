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
        <PageSectionTitle>{t("Your team has practiced")}</PageSectionTitle>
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

  if (found.status !== "ready") {
    return null;
  }

  const { hard, situations, today } = found.data;

  return (
    <>
      <PracticedList company={company} situations={situations} today={today} />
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
