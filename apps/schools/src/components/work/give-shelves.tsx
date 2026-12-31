import { getGivePath, getLibraryPath, getNewPlanPath } from "@/lib/school-paths";
import { type GiveMenu } from "@zoonk/core/schools/work/get-to-give";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";
import { getKindPicture, getSubjectPicture } from "../look/kind-stickers";
import { GoAheadSwitch } from "./go-ahead-switch";

type ShelfProps = {
  classId: string;
  classSubjectId: string;
  menu: GiveMenu;
  /** Whom the teacher came here for. */
  personIds: readonly string[];
};

/** The course's next lessons, or the topics somebody still has to have written, and everything else we have. */
export function LessonShelf({
  classId,
  classSubjectId,
  menu: { goAhead, languages, lessons, subjectKey, topics },
  personIds,
}: ShelfProps) {
  const t = useExtracted();
  const subjectPicture = getSubjectPicture({ languages, subjectKey });

  return (
    <>
      <PictureCards>
        {lessons.map(({ id, minutes, picture, title }) => (
          <PictureCard
            key={id}
            open={{
              href: getGivePath({ classId, lessonId: id, personIds, subjectId: classSubjectId }),
            }}
            picture={picture ?? subjectPicture}
            title={title}
          >
            {t("{minutes, number} min", { minutes })}
          </PictureCard>
        ))}
        {topics.map(({ id, picture, title }) => (
          <PictureCard
            key={id}
            open={{ href: getNewPlanPath({ itemId: id, subjectId: classSubjectId }) }}
            picture={picture ?? subjectPicture}
            state="waiting"
            title={title}
          />
        ))}
        <PictureCard
          open={{ href: getLibraryPath() }}
          picture={getKindPicture("library")}
          title={t({ description: "Where all our lessons are.", message: "The library" })}
        />
      </PictureCards>
      {goAhead !== null && (
        <div className="max-w-column">
          <GoAheadSwitch classSubjectId={classSubjectId} mayGoAhead={goAhead} />
        </div>
      )}
    </>
  );
}

/** What there are questions about, from what the class did last. */
export function PracticeShelf({
  classId,
  classSubjectId,
  menu: { languages, skills, subjectKey },
  personIds,
}: ShelfProps) {
  return (
    <PictureCards>
      {skills.map(({ id, name, picture }) => (
        <PictureCard
          key={id}
          open={{
            href: getGivePath({ classId, personIds, skillId: id, subjectId: classSubjectId }),
          }}
          picture={picture ?? getSubjectPicture({ languages, subjectKey })}
          title={name}
        />
      ))}
    </PictureCards>
  );
}
