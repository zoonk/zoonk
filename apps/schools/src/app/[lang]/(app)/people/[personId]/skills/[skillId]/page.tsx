import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { SkillCodes } from "@/components/library/skill-codes";
import { SkillAnswers } from "@/components/student/skill-answers";
import { getPathsPath, getStudentSkillPath } from "@/lib/learning-paths";
import { getPersonPartPath } from "@/lib/person-paths";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type StudentSkillView, getStudentSkill } from "@zoonk/core/schools/paths/get-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/[personId]/skills/[skillId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A page about one person at a school.", message: "Person" }) };
}

/** A path of its own for it, or one more thing on the one they're on. Nothing when that one is for it already. */
function getPutPath({
  give,
  personId,
  skillId,
}: {
  give: StudentSkillView["give"];
  personId: string;
  skillId: string;
}) {
  if (!give || give.openGoalId === skillId) {
    return null;
  }

  const { classId, classSubjectId, openGoalId } = give;

  return openGoalId
    ? getPersonPartPath({ ask: skillId, part: "work", personId })
    : getPathsPath({ classId, classSubjectId, personIds: [personId], skillId });
}

async function Skill({ params }: Props) {
  const [t, asked] = await Promise.all([getExtracted(), params]);
  const personId = readId(asked.personId) ?? notFound();
  const skillId = readId(asked.skillId) ?? notFound();
  const answer = await getStudentSkill({ personId, skillId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getStudentSkillPath({ personId, skillId })} />;
  }

  const { answers, codes, give, name, today } = readyOrMissing(answer) ?? notFound();
  const href = getPutPath({ give, personId, skillId });

  return (
    <PlaceChildPage
      actions={<SkillCodes codes={codes} />}
      back={{
        href: getPersonPartPath({ part: "work", personId }),
        label: t({
          description: "[class-work] How a student does in what they were given.",
          id: "classWork",
          message: "Work",
        }),
      }}
      bar={
        href && (
          <BottomBar>
            <BottomBarActions>
              <LearnLink className={buttonVariants({ size: "xl", variant: "outline" })} href={href}>
                {t({
                  description:
                    "[button] Gives a student activities on one skill, in their learning path.",
                  message: "Put on the path",
                })}
              </LearnLink>
            </BottomBarActions>
          </BottomBar>
        )
      }
      className="gap-8"
      measure="column"
      title={name}
    >
      <SkillAnswers answers={answers} today={today} />
    </PlaceChildPage>
  );
}

export default function StudentSkillPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Skill {...props} />
    </Suspense>
  );
}
