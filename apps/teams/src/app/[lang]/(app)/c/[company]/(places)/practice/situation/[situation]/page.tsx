import { MarkRead } from "@/components/courses/mark-read";
import { GiveSituation } from "@/components/practice/give-situation";
import { HardForTeam } from "@/components/practice/hard-for-team";
import { PersonCard, PersonColumns, PersonFacts } from "@/components/practice/person-card";
import { PersonBar, PersonToSettle } from "@/components/practice/person-check";
import { PersonMenu } from "@/components/practice/person-menu";
import { PersonScript } from "@/components/practice/person-script";
import { GoalsToReach } from "@/components/practice/practice-parts";
import { WhoTried } from "@/components/practice/who-tried";
import { getCompanyPath } from "@/lib/company-paths";
import { getSituationPage, getTeamPractice, getWhoPracticed } from "@/lib/my-practice";
import { getTraining } from "@/lib/my-trainings";
import { getSituationPagePath } from "@/lib/practice-paths";
import { missing } from "@/lib/ready-or-missing";
import { getCoursePath } from "@/lib/training-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { ScrollTextIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/situation/[situation]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("The other person") };
}

async function readCourse({ params, searchParams }: Props) {
  const [{ company }, { course }] = await Promise.all([params, searchParams]);
  const trainingId = uuidSchema().safeParse(course).data;
  const seen = trainingId ? await getTraining({ company, trainingId }) : null;
  return seen?.status === "ready" ? seen.data : null;
}

/**
 * Who it is, who had it and what to aim for, with the script a press away. Until somebody says it's ready, the script is
 * the page: whoever says so has to read it. Whoever only leads people finds who had it, and giving it.
 */
async function Situation({ params, searchParams }: Props) {
  const { company, situation: situationId } = await params;

  const [t, course, written, practiced, team] = await Promise.all([
    getExtracted(),
    readCourse({ params, searchParams }),
    getSituationPage({ company, situationId }),
    getWhoPracticed({ company, situationId }),
    getTeamPractice(company),
  ]);

  const situation = written.status === "ready" ? written.data : null;
  const people = practiced.status === "ready" ? practiced.data : null;

  const shown = situation
    ? { person: situation.page.person, says: situation.page.opening, starts: situation.page.starts }
    : people;

  if (!shown) {
    return missing();
  }

  const hard = team.status === "ready" ? team.data.hard : [];

  return (
    <PlaceChildPage
      actions={
        <>
          {people && (
            <GiveSituation
              company={company}
              // While a change waits for its yes, that yes is the one thing to do.
              isMain={!situation || situation.isTested}
              situation={{ id: situationId, title: people.title }}
              size="bar"
              today={people.today}
            />
          )}
          {situation && <PersonMenu company={company} situation={situation} />}
        </>
      }
      back={
        course
          ? { href: getCoursePath({ company, trainingId: course.id }), label: course.title }
          : {
              href: getCompanyPath(company, "/practice"),
              label: t({
                description:
                  "[noun] The page of calls and chats somebody practices before the real ones.",
                message: "Practice",
              }),
            }
      }
      bar={
        situation && !situation.isTested && <PersonBar company={company} situation={situation} />
      }
      // Its name is on the card, under the face.
      header={situation !== null && <PersonToSettle company={company} situation={situation} />}
    >
      {situation && !situation.isTested ? (
        <PersonScript company={company} situation={situation} />
      ) : (
        <PersonColumns>
          <PersonCard {...shown}>
            {situation && (
              <LearnLink
                className={buttonVariants({ variant: "outline" })}
                href={`${getSituationPagePath({ company, situationId })}/edit`}
              >
                <ScrollTextIcon aria-hidden="true" />
                {t({
                  description:
                    "A button under an invented person people practice with. Opens everything written about them, such as what they want and what they don't say, where it's changed too.",
                  message: "Read the script",
                })}
              </LearnLink>
            )}
          </PersonCard>
          <PersonFacts>
            {people && <WhoTried company={company} {...people} />}
            {situation && (
              <GoalsToReach goals={situation.page.goals}>
                {(goal) => (
                  <HardForTeam
                    company={company}
                    goal={goal}
                    hard={hard}
                    title={situation.page.title}
                  />
                )}
              </GoalsToReach>
            )}
          </PersonFacts>
        </PersonColumns>
      )}
      {course && situation && (
        <MarkRead company={company} lessonId={situationId} trainingId={course.id} />
      )}
    </PlaceChildPage>
  );
}

export default function SituationPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Situation {...props} />
    </Suspense>
  );
}
