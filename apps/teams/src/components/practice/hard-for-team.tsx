import { NeedLink } from "@/components/company/need-link";
import { ExplainBetter } from "@/components/courses/ask-for-change";
import { canChange } from "@/components/courses/can-change";
import { getCompanyPath } from "@/lib/company-paths";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { type seeTeamPractice } from "@zoonk/core/practice/see-team";
import { getExtracted } from "next-intl/server";
import { type z } from "zod";

type Hard = z.output<typeof seeTeamPractice.output>["hard"];
type Topic = Hard[number]["topics"][number];

async function TeachIt({
  company,
  topic: { goal, title, trainingId },
}: {
  company: string;
  topic: Topic;
}) {
  const t = await getExtracted();

  const [training, cost] = trainingId
    ? await Promise.all([
        getTraining({ company, trainingId }),
        getWritingCost({ company, trainingId }),
      ])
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
          "Already typed after “Our team needs” in the box that makes a course. {title} is a conversation people practiced, such as The sofa arrived torn, and {goal} what most of them don't do, such as Find out what she needs.",
        message: "to do better at “{title}”: {goal}",
        values: { goal, title },
      })}
      size="sm"
      variant="outline"
    >
      {t({
        description:
          "A button. Beside what's hard for a team in practice: opens a new course about it.",
        message: "Make a lesson",
      })}
    </NeedLink>
  );
}

/** Beside a goal most of a team doesn't reach yet. Only of teams of five or more, and never who. */
export async function HardForTeam({
  company,
  goal,
  hard,
  title,
}: {
  company: string;
  goal: string;
  hard: Hard;
  title: string;
}) {
  const t = await getExtracted();

  const found = hard.flatMap(({ group, topics }) =>
    topics.flatMap((topic) =>
      topic.goal === goal && topic.title === title ? [{ group, topic }] : [],
    ),
  );

  const [first] = found;

  return (
    first && (
      <span className="text-muted-foreground flex items-center gap-3 text-sm">
        {t({
          description:
            "Title over what most of a team doesn't do yet when they practice. {team} is the team.",
          message: "Hard for {team}",
          values: { team: found.map(({ group }) => group).join(", ") },
        })}
        <TeachIt company={company} topic={first.topic} />
      </span>
    )
  );
}
