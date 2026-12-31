import { getShowLessonPath } from "@/lib/school-paths";
import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { CheckQuestions } from "../plan/check-questions";
import { WrittenWith } from "./written-with";

/** A topic's lessons, each opening on the class's big screen, and what to ask out loud with their answers. */
export function LessonPiece({
  back,
  page: { board, item, lessons, moreLessons, plan },
}: {
  back: { href: string; label: string };
  page: LibraryPage;
}) {
  const t = useExtracted();

  return (
    <PlaceChildPage back={back} title={t("Lesson")}>
      {(lessons.length > 0 || moreLessons) && (
        <Doors>
          {lessons.map(({ id, minutes, picture, title }) => (
            <Door
              key={id}
              open={
                board
                  ? {
                      href: getShowLessonPath({
                        classId: board.classId,
                        from: { itemId: item.id },
                        lessonId: id,
                        subjectId: board.classSubjectId,
                      }),
                    }
                  : undefined
              }
              picture={picture ?? getKindPicture("lesson")}
              title={title}
            >
              {t("{minutes, number} min", { minutes })}
            </Door>
          ))}
        </Doors>
      )}
      {plan && plan.content.check.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "[heading] Questions a teacher asks the class by voice.",
              message: "Ask out loud",
            })}
          </PageSectionTitle>
          <div className="pt-2" lang={plan.language}>
            <CheckQuestions check={plan.content.check} icons={plan.content.icons} />
          </div>
        </PageSection>
      )}
      <WrittenWith sources={plan?.content.sources ?? []} />
    </PlaceChildPage>
  );
}
