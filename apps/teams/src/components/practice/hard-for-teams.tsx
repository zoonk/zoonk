import { NeedLink } from "@/components/company/need-link";
import { ExplainBetter } from "@/components/courses/ask-for-change";
import { canChange } from "@/components/courses/can-change";
import { getCompanyPath } from "@/lib/company-paths";
import { getTeamPractice } from "@/lib/my-practice";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";

type Team = Extract<Awaited<ReturnType<typeof getTeamPractice>>, { status: "ready" }>["data"];
type Topic = Team["hard"][number]["topics"][number];

/** The course that has this conversation says it better. Without one, a new course opens with it typed. */
async function TeachIt({
  company,
  topic: { goal, title, trainingId },
}: {
  company: string;
  topic: Topic;
}) {
  const t = await getExtracted();

  const [training, cost] = trainingId
    ? await Promise.all([getTraining({ company, trainingId }), getWritingCost(company)])
    : [];

  if (trainingId && training?.status === "ready" && cost?.status === "ready") {
    return (
      canChange(training.data) && (
        <ExplainBetter about={goal} company={company} cost={cost.data} trainingId={trainingId} />
      )
    );
  }

  return (
    <NeedLink
      href={getCompanyPath(company, NEW_COURSE_PATH)}
      need={t({
        description:
          "Already typed after “Our team needs to” in the box that makes a course. {title} is a conversation people practiced, such as The sofa arrived torn, and {goal} what most of them don't do, such as Find out what she needs.",
        message: "do better at “{title}”: {goal}",
        values: { goal, title },
      })}
      size="sm"
      variant="outline"
    >
      {t({
        description:
          "[button] Beside what's hard for a team in practice: opens a new course about it.",
        message: "Make a lesson",
      })}
    </NeedLink>
  );
}

/** What each team of five or more finds hard in practice: an order, no numbers and never who. */
export async function HardForTeams({ company, mayWrite }: { company: string; mayWrite: boolean }) {
  const [t, found] = await Promise.all([getExtracted(), getTeamPractice(company)]);

  if (found.status !== "ready") {
    return null;
  }

  return found.data.hard.map(({ group, topics }) => (
    <PageSection key={group}>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description:
              "Title over what most of a team doesn't do yet when they practice. {team} is the team.",
            message: "Hard for {team}",
            values: { team: group },
          })}
        </PageSectionTitle>
        <span className="text-muted-foreground text-sm">{t("New on Mondays")}</span>
      </PageSectionHeader>
      <ListGroup as="ol">
        {topics.map((topic, index) => (
          <li key={topic.title + topic.goal}>
            <ListRow className="items-center">
              <ListRowLeading className="text-muted-foreground font-mono text-xs">
                {index + 1}
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{topic.goal}</ListRowTitle>
                <ListRowDescription>{topic.title}</ListRowDescription>
              </ListRowContent>
              {index === 0 && mayWrite && <TeachIt company={company} topic={topic} />}
            </ListRow>
          </li>
        ))}
      </ListGroup>
    </PageSection>
  ));
}
