import { getOwnTopicPath } from "@/lib/own-subject-paths";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type MySubjectPage } from "@zoonk/core/schools/student/get-my-subjects";
import { type SubjectTopic } from "@zoonk/core/schools/student/plan-subject";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { useExtracted } from "next-intl";
import { Door } from "../look/doors";
import { ItemDoor } from "./item-door";
import { getOwnSubjectPicture } from "./item-picture";

type Shown = Pick<MySubjectPage, "languages" | "subject">;

const PICTURE_SIZE = 96;

/** In color and with no card behind it: what looks pressable is, and what they haven't reached isn't. */
function Ahead({ picture, title }: { picture: LessonIcon | null; title: string }) {
  const t = useExtracted();

  return (
    <li className="flex min-w-0 flex-col items-center justify-center gap-3 px-3 py-4 text-center">
      <LessonPicture className="size-14 sm:size-16" picture={picture} size={PICTURE_SIZE} />
      <span className="text-muted-foreground text-sm font-medium text-balance wrap-anywhere">
        {title}
      </span>
      <span className="sr-only">
        {t({
          description:
            "Said by a screen reader after the name of a lesson a student hasn't reached yet.",
          message: "Comes later",
        })}
      </span>
    </li>
  );
}

/** One topic of a student's course. */
export function TopicDoor({
  languages,
  subject,
  topic: { done, id, lessons, picture, place, title },
}: Shown & { topic: SubjectTopic }) {
  const t = useExtracted();
  const shown = picture ?? getOwnSubjectPicture({ languages, subject });

  return place === "ahead" ? (
    <Ahead picture={shown} title={title} />
  ) : (
    <Door
      open={{ href: getOwnTopicPath({ classSubjectId: subject.id, topicId: id }) }}
      picture={shown}
      progress={{
        label: t({
          description: "Said by a screen reader after a topic's name: how many of its lessons.",
          message: "{done, number} of {total, number} lessons done",
          values: { done, total: lessons.length },
        }),
        share: done / lessons.length,
      }}
      state={done === lessons.length ? "done" : undefined}
      title={title}
    />
  );
}

/** One lesson of a topic: to do over, to do next, or for later. */
export function LessonDoor({
  languages,
  lesson: { item, picture, state, title },
  subject,
}: Shown & { lesson: SubjectTopic["lessons"][number] }) {
  const t = useExtracted();

  return item ? (
    <ItemDoor
      item={{ ...item, title }}
      languages={languages}
      state={state === "done" ? "done" : undefined}
    >
      {state === "next" &&
        t({ description: "[navigation-action] The lesson a student does next.", message: "Next" })}
    </ItemDoor>
  ) : (
    <Ahead picture={picture ?? getOwnSubjectPicture({ languages, subject })} title={title} />
  );
}
