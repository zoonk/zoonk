import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { SkillCodes } from "@/components/library/skill-codes";
import { getKindPicture } from "@/components/look/kind-stickers";
import { ThingHead } from "@/components/look/thing-head";
import { LevelWalls } from "@/components/results/level-walls";
import { getClassReportPath } from "@/lib/class-paths";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getReportSkill } from "@zoonk/core/schools/results/get-results";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/report/skill">;

const PICTURE = 96;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[noun] One page about what a class did in a term and what it knows.",
      message: "Report",
    }),
  };
}

async function Skill({ params, searchParams }: Props) {
  const [t, { classId }, query] = await Promise.all([getExtracted(), params, searchParams]);

  const asked = {
    classId: isUuid(classId) ? classId : notFound(),
    subjectId: readId(query.subject) ?? null,
    termKey: typeof query.term === "string" ? query.term : null,
  };

  const answer = await getReportSkill({ ...asked, skillId: readId(query.skill) ?? notFound() });

  if (answer.status === "signedOut") {
    return <SignInGate next={getClassReportPath(classId, asked)} />;
  }

  const { skill, students } = readyOrMissing(answer) ?? notFound();

  return (
    <PlaceChildPage
      back={{
        href: getClassReportPath(classId, asked),
        label: t({
          description: "[noun] One page about what a class did in a term and what it knows.",
          message: "Report",
        }),
      }}
      className="gap-9"
      header={
        <ThingHead
          art={
            <LessonPicture
              className="size-full"
              picture={skill.picture ?? getKindPicture("lesson")}
              size={PICTURE}
            />
          }
          line={skill.codes.length > 0 && <SkillCodes codes={skill.codes} />}
          title={skill.name}
        />
      }
    >
      <LevelWalls students={students} />
    </PlaceChildPage>
  );
}

export default function ReportSkillPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Skill {...props} />
    </Suspense>
  );
}
