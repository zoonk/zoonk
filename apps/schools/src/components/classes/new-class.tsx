"use client";

import { makeClassAction } from "@/lib/class-actions";
import { getClassPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { GradeRows } from "./grade-rows";
import { NOBODY, NamesField } from "./names-field";
import { NameStep, TeachesDoors } from "./new-class-steps";
import { type NewClassAsked, useNewClass } from "./use-new-class";

type NewClassState = ReturnType<typeof useNewClass>;

function useStepTitle({ called, step }: Pick<NewClassState, "called" | "step">): string {
  const t = useExtracted();

  return {
    grades: t({
      description: "Asks for each student's grade, in a class that has several.",
      message: "Which grade is each one in?",
    }),
    name: t({
      description: "Asks for the name of a new class.",
      message: "What’s the class called?",
    }),
    teaches: t({
      description: "Asks a teacher for their subjects in one class. {name} is the class.",
      message: "What do you teach {name}?",
      values: { name: called },
    }),
    who: t({
      description: "Asks a teacher who the students of a class are. {name} is the class.",
      message: "Who’s in {name}?",
      values: { name: called },
    }),
  }[step];
}

function StepAnswer({
  grades,
  state,
  title,
}: Pick<NewClassAsked, "grades"> & { state: NewClassState; title: string }) {
  const { gradeKeys, name, offered, own, people, step, students, taught } = state;

  switch (step) {
    case "name":
      return (
        <NameStep
          gradeKeys={gradeKeys}
          grades={grades.length > 1 ? grades : []}
          label={title}
          name={name}
          onGrades={state.setSaidGrades}
          onName={state.setName}
        />
      );
    case "who":
      return (
        <div className="max-w-column">
          <NamesField classGrades={[]} isTitled onChange={state.setStudents} value={students} />
        </div>
      );
    case "grades":
      return (
        <div className="max-w-column">
          <GradeRows
            grades={own}
            onChange={(picked) => state.setStudents({ ...students, grades: picked })}
            picked={students.grades}
            students={people.map((one) => ({ id: String(one.number), name: one.name }))}
          />
        </div>
      );
    case "teaches":
      return <TeachesDoors offered={offered} onChange={state.setTeaches} picked={taught} />;
    default:
      return null;
  }
}

/** A class, one question at a time: what it's called, who's in it and, for a teacher alone, what they teach it. */
export function NewClass({ schoolId, ...asked }: NewClassAsked & { schoolId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const formId = useId();
  const { change, pending } = useChange();
  const state = useNewClass(asked);
  const title = useStepTitle(state);
  const { goBack, goOn, gradeKeys, isAnswered, name, people, skipStudents, step, taught } = state;

  const save = (students = state.students) =>
    change(
      () =>
        makeClassAction({
          gradeKeys,
          grades: students.grades,
          name,
          schoolId,
          students: students.names,
          // A university names its own subjects, so a teacher alone there has none to pick from yet.
          subjectKeys: asked.isAlone && taught.length > 0 ? taught : undefined,
        }),
      {
        onDone: ({ classId }) => router.push(getClassPath(classId)),
        why: { nameTaken: t("There’s already a class with that name.") },
      },
    );

  return (
    <>
      <PageHeader>
        <PageHeaderContent>
          <PageTitle>{title}</PageTitle>
        </PageHeaderContent>
      </PageHeader>
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          if (isAnswered && !pending) {
            (goOn ?? save)();
          }
        }}
      >
        <fieldset className="min-w-0" disabled={pending}>
          <StepAnswer grades={asked.grades} state={state} title={title} />
        </fieldset>
      </form>
      <BottomBar>
        <BottomBarActions
          back={
            goBack && (
              <Button onClick={goBack} size="lg" variant="outline">
                {t("Back")}
              </Button>
            )
          }
          secondary={
            step === "who" &&
            people.length === 0 && (
              <Button
                onClick={() => (goOn ? skipStudents() : save(NOBODY))}
                size="lg"
                variant="outline"
              >
                {t({
                  description: "[button] Leaves a question for another day.",
                  message: "Later",
                })}
              </Button>
            )
          }
        >
          <EnterButton busy={pending} disabled={!isAnswered} form={formId} size="lg" type="submit">
            {goOn
              ? t({
                  description: "[navigation-action] Goes on to the next question.",
                  message: "Next",
                })
              : t("Make the class")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

export function NewClassSkeleton() {
  return (
    <div aria-hidden="true" className="max-w-column flex items-center gap-4">
      <Skeleton className="size-16 rounded-full" />
      <Skeleton className="h-14 flex-1 rounded-md" />
    </div>
  );
}
