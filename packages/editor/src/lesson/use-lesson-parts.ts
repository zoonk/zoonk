"use client";

import { type BrandLessonDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { type BlocksProps } from "./content-blocks";
import { type Edit, readText, takeTheirs, writeAt } from "./content-paths";
import { type DraftIdea, type LessonDraft } from "./draft-schema";
import {
  type QuestionView,
  type ScreenView,
  viewIdeas,
  viewQuestions,
  viewScreens,
} from "./draft-views";
import {
  addScreen,
  deleteQuestion,
  deleteScreen,
  moveScreen,
  putBackScreen,
  takeTheirOrder,
  writeQuestion,
  writeScreen,
} from "./draft-writes";
import { type NewScreen, startQuestion, startScreen } from "./new-screens";
import { type useLessonDraft } from "./use-lesson-draft";

type Written = ReturnType<typeof useLessonDraft>;
type AskFor = NonNullable<BlocksProps["askFor"]>;

/** Where a screen or a question is now, whatever was written or published since. */
type Place = {
  read: (draft: LessonDraft, lesson: BrandLessonDetail) => ScreenView["content"] | undefined;
  write: (draft: LessonDraft, lesson: BrandLessonDetail, edit: Edit) => LessonDraft;
};

function placeOfScreen({ key }: ScreenView): Place {
  const find = (draft: LessonDraft, { screens }: BrandLessonDetail) =>
    viewScreens({ draft, screens }).find((view) => view.key === key);

  return {
    read: (draft, lesson) => find(draft, lesson)?.content,
    write: (draft, lesson, edit) => {
      const view = find(draft, lesson);
      return view ? writeScreen(draft, view, { content: edit(view.content) }) : draft;
    },
  };
}

function placeOfQuestion({ key }: QuestionView): Place {
  const find = (draft: LessonDraft, { questions }: BrandLessonDetail) =>
    viewQuestions({ draft, questions }).find((view) => view.key === key);

  return {
    read: (draft, lesson) => find(draft, lesson)?.content,
    write: (draft, lesson, edit) => {
      const view = find(draft, lesson);
      return view ? writeQuestion(draft, view, edit(view.content)) : draft;
    },
  };
}

/** Opens the new card for typing, once it's painted. */
function startTyping(key: string): void {
  requestAnimationFrame(() => {
    const card = document.querySelector(`[id="${key}"]`);
    card?.scrollIntoView({ block: "nearest" });
    card?.querySelector<HTMLElement>("[data-line] button")?.click();
  });
}

/** Everything someone does to a lesson's screens, in the draft until they publish. */
export function useScreenParts({
  lesson,
  written,
}: {
  lesson: BrandLessonDetail;
  written: Written;
}) {
  const t = useExtracted();
  const { draft, update } = written;
  const { screens } = lesson;

  function add(screen: NewScreen, at: number) {
    const added = addScreen({ ...startScreen(screen), at, draft, screens });

    const isFirstRecap =
      screen === "recap" && viewIdeas({ draft, ideas: lesson.ideas }).list.length === 0;

    const list = [{ about: "", key: crypto.randomUUID(), label: "", text: "" }];

    update(() =>
      isFirstRecap ? { ...added.draft, ideas: { list, was: lesson.ideas } } : added.draft,
    );

    startTyping(added.key);
  }

  function remove(view: ScreenView, at: number) {
    const before = draft;
    update((current) => deleteScreen({ draft: current, ideas: lesson.ideas, screens, view }));

    written.offerUndo(
      showSuccessToast(t("Screen deleted"), {
        label: t("Undo"),
        onClick: () =>
          update((current, saved) =>
            putBackScreen({ at, before, draft: current, screens: saved.screens, view }),
          ),
      }),
    );
  }

  return {
    add,
    change: (view: ScreenView, change: Parameters<typeof writeScreen>[2]) =>
      update((current) => writeScreen(current, view, change)),
    move: ({ key }: ScreenView, by: -1 | 1) =>
      update((current) => moveScreen({ by, draft: current, key, screens })),
    remove,
    takeTheirIdeas: () => update((current) => ({ ...current, ideas: null })),
    takeTheirOrder: () => update((current) => takeTheirOrder(current, screens)),
    /** Lets go of this person's picture, marks and `paths` for what someone else put there. */
    takeTheirs: (view: ScreenView, paths: readonly string[][]) =>
      update((current) =>
        view.live
          ? writeScreen(
              current,
              { ...view, isTheirs: false },
              {
                beside: view.live.beside,
                content: takeTheirs(view.live.content, paths)(view.content),
                isDrawn: false,
                picture: view.live.picture && {
                  id: view.live.picture.id,
                  url: view.live.picture.url,
                },
                sourceTitle: view.live.source?.title ?? null,
              },
            )
          : current,
      ),
    writeIdeas: (list: DraftIdea[]) =>
      update((current) => ({
        ...current,
        ideas: { list, was: current.ideas?.was ?? lesson.ideas },
      })),
  };
}

/** The same, for what practice asks. */
export function useQuestionParts({ update }: Written) {
  return {
    add: (): string => {
      const key = crypto.randomUUID();

      const question = {
        content: startQuestion(),
        isDeleted: false,
        sent: null,
        was: null,
        wasAnswers: [],
      };

      update((current) => ({ ...current, questions: { ...current.questions, [key]: question } }));

      return key;
    },
    edit: (view: QuestionView, edit: Edit) =>
      update((current, saved) => placeOfQuestion(view).write(current, saved, edit)),
    remove: (view: QuestionView) => update((current) => deleteQuestion(current, view)),
  };
}

/** Has our AI write a line again, in whatever its screen or question says by then. */
export function useAskFor({ lesson, written }: { lesson: BrandLessonDetail; written: Written }) {
  const askAt =
    ({ read, write }: Place): AskFor =>
    ({ path }, words) => ({
      onAsk: () =>
        written.waitFor({
          read: (draft, saved) => {
            const content = read(draft, saved);
            return content && readText(content, path);
          },
          write: (text) => (draft, saved) => write(draft, saved, writeAt(path, text)),
        }),
      place: { ...words, lessonId: lesson.id },
    });

  return {
    question: (view: QuestionView) => askAt(placeOfQuestion(view)),
    screen: (view: ScreenView) => askAt(placeOfScreen(view)),
  };
}
