"use client";

import { useTaskAsideShown } from "@zoonk/learn/_components/task-header";
import { type TutorIdentity, useTutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { type QuestionTutor, type TutorItem } from "@zoonk/learn/questions/question-tutor";
import { LessonRichLine } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { useMemo } from "react";
import { type LessonTutorConfig } from "../lesson/tutor/lesson-tutor-context";
import { type LessonQuestionContext } from "./lesson-question-context";
import { type LessonQuestionNavigation } from "./lesson-question-navigation";
import { LessonQuestionHostProvider } from "./lesson-question-provider";
import { TutorBuddyProvider } from "./tutor-buddy";
import { TutorAskButton, TutorConversationLink, TutorDock } from "./tutor-dock";

function ItemQuote({ item }: { item: TutorItem }) {
  const t = useExtracted();
  const question = () => <LessonRichLine text={item.text} />;

  return (
    <p
      className="text-muted-foreground border-input mx-4 mt-3.5 line-clamp-2 border-l-2 pl-2.5 text-xs leading-relaxed"
      data-slot="tutor-quote"
    >
      {item.answered
        ? t.rich("About your answer to “<question></question>”", { question })
        : t.rich({
            description:
              "Heads the study buddy's panel with what the learner is asking about: a question, a lesson's title or the title of a lesson screen.",
            message: "About “<question></question>”",
            values: { question },
          })}
    </p>
  );
}

function ItemBuddy({
  children,
  context,
  identity,
  item,
  navigation,
}: {
  children: React.ReactNode;
  context: LessonQuestionContext;
  identity: TutorIdentity;
  item: TutorItem | null;
  navigation: LessonQuestionNavigation;
}) {
  const missed = item?.missed ?? false;
  const reteaches = item?.lesson?.step === null;

  return (
    <TutorBuddyProvider
      context={item && context}
      identity={identity}
      navigation={navigation}
      quote={item && <ItemQuote item={item} />}
      suggests={missed || reteaches}
      visit={item ? `${item.position}:${item.itemId}` : ""}
    >
      {children}
    </TutorBuddyProvider>
  );
}

function ItemTutor({
  children,
  item,
  tutor,
}: {
  children: React.ReactNode;
  item: TutorItem | null;
  tutor: LessonTutorConfig;
}) {
  const identity = useTutorIdentity(tutor.buddy);
  const asideShown = useTaskAsideShown();
  const itemId = item?.itemId ?? "";
  const lesson = item?.lesson;

  const target = useMemo(
    () =>
      lesson ? { kind: "lesson" as const, lessonId: lesson.id } : { itemId, kind: "item" as const },
    [itemId, lesson],
  );

  const activeContext = useMemo<LessonQuestionContext>(() => {
    if (lesson) {
      const { step } = lesson;

      if (!step) {
        return { kind: "lesson", lessonId: lesson.id };
      }

      const where = { mistakeId: step.mistakeId, step: { id: step.id }, stepIndex: item.position };

      return step.answer
        ? { kind: "answer", selectedAnswer: step.answer, ...where }
        : { kind: "step", ...where };
    }

    return {
      answered: item?.answered ?? false,
      blockId: item?.blockId ?? null,
      itemId,
      kind: "item",
      ...(item?.mistakeId && { mistakeId: item.mistakeId }),
    };
  }, [item, itemId, lesson]);

  return (
    <LessonQuestionHostProvider
      connection={tutor.connection}
      host={{
        activeContext,
        canAskQuestions: tutor.canAsk && item !== null,
        lessonStepIds: lesson?.step ? [lesson.step.id] : [],
        preload: asideShown,
        suggestions: lesson && !lesson.step ? tutor.suggestions : undefined,
      }}
      target={target}
    >
      <ItemBuddy
        context={activeContext}
        identity={identity}
        item={item}
        navigation={tutor.navigation}
      >
        {children}
      </ItemBuddy>
    </LessonQuestionHostProvider>
  );
}

export function getQuestionTutor(tutor: LessonTutorConfig): QuestionTutor {
  return {
    aside: <TutorDock />,
    asideMeta: (meta) => <TutorConversationLink fallback={meta} />,
    button: <TutorAskButton />,
    wrap: (item, children) => (
      <ItemTutor item={item} tutor={tutor}>
        {children}
      </ItemTutor>
    ),
  };
}
