import { getShowLessonPath } from "@/lib/school-paths";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { Door } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";

/** Any lesson the class is at can go on its board, one screen at a time. */
export function LessonDoors({ room: { classId, classSubjectId, lessons } }: { room: RoomToAsk }) {
  return (
    <PictureCards>
      {lessons.map(({ id, picture, title }) => (
        <Door
          key={id}
          open={{
            href: getShowLessonPath({
              classId,
              from: "asking",
              lessonId: id,
              subjectId: classSubjectId,
            }),
          }}
          picture={picture ?? getKindPicture("lesson")}
          title={title}
        />
      ))}
    </PictureCards>
  );
}
