"use client";

import { publishCourseAction } from "@/lib/dashboard/course-actions";
import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import {
  type BrandCourseDetail,
  type OutlineLesson,
} from "@zoonk/core/brands/courses/get-brand-course";
import { isReadyLesson } from "@zoonk/core/brands/courses/lesson-state";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { usePublish } from "../use-publish";

const MIN_LESSONS = 2;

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

/** One press for the whole course. While a lesson isn't ready, it opens that one instead. */
function PublishBar({
  course,
  onUnready,
  opening,
}: {
  course: BrandCourseDetail;
  onUnready: (lesson: OutlineLesson) => void;
  opening: boolean;
}) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const { chapters, id: courseId } = course;
  const lessons = chapters.flatMap((chapter) => chapter.lessons);

  function press() {
    const unready = lessons.find(({ isNamed, state }) => !isNamed || !isReadyLesson(state));

    if (unready) {
      onUnready(unready);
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
          disabled={lessons.length < MIN_LESSONS}
          onClick={press}
        >
          {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

/** What's next for a course that isn't on the page yet: its first lesson, then the page. */
export function MakeCourseBar({
  onAdd,
  ...bar
}: React.ComponentProps<typeof PublishBar> & { onAdd: (chapterId: string) => void }) {
  const { chapters, onPage } = bar.course;
  const [first] = chapters;

  if (!onPage || onPage.isLive) {
    return null;
  }

  return first && chapters.every(({ lessons }) => lessons.length === 0) ? (
    <FirstLessonBar onAdd={() => onAdd(first.id)} />
  ) : (
    <PublishBar {...bar} />
  );
}
