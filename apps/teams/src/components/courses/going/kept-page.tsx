import { LESSONS_ACROSS } from "@/components/courses/draft/lesson-cards";
import { SettleStillRight } from "@/components/courses/draft/settle-still-right";
import { getCompanyPath } from "@/lib/company-paths";
import { getKeptCourse } from "@/lib/keep-right";
import { getStillRightLessonPath } from "@/lib/training-paths";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";

/** For whoever keeps it right and does nothing else with it: its lessons, and the one question. */
export async function KeptPage({ company, trainingId }: { company: string; trainingId: string }) {
  const [t, { fixer, isAsked, lessons, title }] = await Promise.all([
    getExtracted(),
    getKeptCourse({ company, trainingId }),
  ]);

  return (
    <PlaceChildPage
      back={{
        href: getCompanyPath(company),
        label: t({ description: "[app-home] The first page of a company's app.", message: "Home" }),
      }}
      title={title}
    >
      {isAsked && (
        <SettleStillRight
          company={company}
          cost={null}
          fixer={fixer}
          leadsTo={getCompanyPath(company)}
          trainingId={trainingId}
        />
      )}
      <PictureCards most={LESSONS_ACROSS}>
        {lessons.map(({ id, picture, title: name }) => (
          <PictureCard
            key={id}
            open={{ href: getStillRightLessonPath({ company, lessonId: id, trainingId }) }}
            picture={picture}
            title={name}
          />
        ))}
      </PictureCards>
    </PlaceChildPage>
  );
}
