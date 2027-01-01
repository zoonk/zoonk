"use client";

import { publishCourseAction } from "@/lib/dashboard/course-actions";
import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import {
  type BrandCourseDetail,
  type OutlineLesson,
} from "@zoonk/core/brands/courses/get-brand-course";
import { isReadyLesson } from "@zoonk/core/brands/courses/lesson-state";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePublish } from "../use-publish";
import { CourseCoverPicker } from "./course-cover-picker";
import { WriteLessonsBar } from "./write-lessons-bar";

type MadeCourse = BrandCourseDetail & { onPage: NonNullable<BrandCourseDetail["onPage"]> };

const MIN_LESSONS = 2;
const LOOK_EVERY_MS = 4000;

/** All there is to do in a course that has nothing yet. */
function FirstLessonBar({ onAdd }: { onAdd: () => void }) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton aria-haspopup="dialog" onClick={onAdd}>
          {t("Add a lesson")}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

/**
 * One press for the whole course. While a lesson isn't ready it opens that one instead, and asks for
 * a cover when it has none.
 */
function PublishBar({
  course: { chapters, id: courseId, onPage },
  onUnready,
  opening,
}: {
  course: MadeCourse;
  onUnready: (lesson: OutlineLesson) => void;
  opening: boolean;
}) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const [isPicking, setIsPicking] = useState(false);
  const lessons = chapters.flatMap((chapter) => chapter.lessons);

  function press() {
    const unready = lessons.find(({ isNamed, state }) => !isNamed || !isReadyLesson(state));

    if (unready) {
      onUnready(unready);
      return;
    }

    if (!onPage.cover && !onPage.isTranslation) {
      setIsPicking(true);
      return;
    }

    const drafts = Object.fromEntries(
      lessons.flatMap(({ id, state }) => (state.savedAt ? [[id, state.savedAt]] : [])),
    );

    publish({
      message: t("It’s on your page"),
      save: async (keyOf): Promise<PublishAnswer> => {
        const sends = { courseId, drafts };
        const answer = await publishCourseAction({ ...sends, requestKey: keyOf(sends) });

        // A colleague changed one meanwhile, which this page is drawn with again.
        return answer.status === "notReady" ? { status: "changed" } : answer;
      },
    });
  }

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton
          busy={publishing || opening}
          disabled={
            lessons.length < MIN_LESSONS || lessons.some(({ state }) => state.status === "writing")
          }
          onClick={press}
        >
          {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
        </EnterButton>
      </BottomBarActions>
      {isPicking && <CourseCoverPicker onClose={() => setIsPicking(false)} onPage={onPage} />}
    </BottomBar>
  );
}

/** One our AI can write now. What its pages can't carry waits for the team instead. */
const isForAI = ({ hasMaterial, isNamed, state }: OutlineLesson): boolean =>
  isNamed && hasMaterial && state.status === "unwritten" && state.problem?.code !== "noLesson";

/**
 * What's next for a course that isn't on the page yet: its first lesson, the ones our AI can write,
 * then the page. While some are written, the screen is drawn again as each one is done.
 */
export function MakeCourseBar({
  course,
  onAdd,
  ...bar
}: Omit<React.ComponentProps<typeof PublishBar>, "course"> & {
  course: BrandCourseDetail;
  onAdd: (chapterId: string) => void;
}) {
  const { chapters, id: courseId, onPage } = course;
  const [first] = chapters;
  const router = useRouter();
  const lessons = chapters.flatMap((chapter) => chapter.lessons);
  const lessonIds = lessons.filter((lesson) => isForAI(lesson)).map(({ id }) => id);

  usePoll({
    active: lessons.some(({ state }) => state.status === "writing"),
    intervalMs: LOOK_EVERY_MS,
    onPoll: () => router.refresh(),
    startNow: false,
  });

  if (!onPage || onPage.isLive) {
    return null;
  }

  if (first && lessons.length === 0) {
    return <FirstLessonBar onAdd={() => onAdd(first.id)} />;
  }

  return lessonIds.length > 0 ? (
    <WriteLessonsBar
      courseId={courseId}
      isTranslation={onPage.isTranslation}
      lessonIds={lessonIds}
    />
  ) : (
    <PublishBar {...bar} course={{ ...course, onPage }} />
  );
}
