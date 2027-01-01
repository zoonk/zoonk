"use client";

import {
  type MySubjectPage,
  type SubjectLesson,
} from "@zoonk/core/schools/student/get-my-subjects";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { Doors } from "../look/doors";
import { ItemDoor } from "./item-door";
import { getOwnSubjectPicture } from "./item-picture";

type Shown = Pick<MySubjectPage, "languages" | "subject">;

const PICTURE_SIZE = 96;

/** In color and with no card behind it: what looks pressable is, and what the class hasn't reached isn't. */
function LessonAhead({
  languages,
  lesson: { picture, title },
  subject,
}: Shown & { lesson: SubjectLesson }) {
  const t = useExtracted();

  return (
    <li className="flex min-w-0 flex-col items-center justify-center gap-3 px-3 py-4 text-center">
      <LessonPicture
        className="size-14 sm:size-16"
        picture={picture ?? getOwnSubjectPicture({ languages, subject })}
        size={PICTURE_SIZE}
      />
      <span className="text-muted-foreground text-sm font-medium text-balance wrap-anywhere">
        {title}
      </span>
      <span className="sr-only">{t("Your class isn’t there yet")}</span>
    </li>
  );
}

function LessonDoor({ lesson, ...shown }: Shown & { lesson: SubjectLesson }) {
  const t = useExtracted();
  const { item, state, title } = lesson;

  if (!item) {
    return <LessonAhead lesson={lesson} {...shown} />;
  }

  return (
    <ItemDoor
      item={{ ...item, title }}
      languages={shown.languages}
      state={state === "done" ? "done" : undefined}
    >
      {state === "next" &&
        t({ description: "[navigation-action] The lesson a student does next.", message: "Next" })}
    </ItemDoor>
  );
}

/** The course in its own order, then whatever else the teacher gave in this subject. */
export function SubjectUnits({
  others,
  units,
  ...shown
}: Shown & Pick<MySubjectPage, "others" | "units">) {
  const t = useExtracted();

  return (
    <>
      {units.map(({ id, lessons, title }) => (
        <PageSection key={id}>
          <PageSectionTitle>{title}</PageSectionTitle>
          <Doors count={lessons.length}>
            {lessons.map((lesson) => (
              <LessonDoor key={lesson.key} lesson={lesson} {...shown} />
            ))}
          </Doors>
        </PageSection>
      ))}
      {others.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("From your teacher")}</PageSectionTitle>
          <Doors count={others.length}>
            {others.map(({ isDone, ...item }) => (
              <ItemDoor
                item={item}
                key={item.key}
                languages={shown.languages}
                state={isDone && !item.isAgain ? "done" : undefined}
              >
                {item.isAgain &&
                  t({
                    description: "Takes a test they already handed in once more.",
                    message: "Try again",
                  })}
              </ItemDoor>
            ))}
          </Doors>
        </PageSection>
      )}
    </>
  );
}
