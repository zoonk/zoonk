"use client";

import { type WritingTaskContent } from "@zoonk/core/schools/library/writing-task-content";
import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { type giveWork } from "@zoonk/core/schools/work/give-work";
import { type Rubrics } from "@zoonk/core/schools/writing/see-rubrics";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { TextPreview } from "../reading/text-preview";
import { RubricFields } from "../writing/rubric-fields";
import { TextsFirstFields } from "../writing/texts-first-fields";
import { DueChoices, type Receivers, WhoChoices } from "./give-choices";
import { type OwnWork, OwnWorkFields } from "./own-work-fields";
import { useGiveWork } from "./use-give-work";

type Work = z.input<typeof giveWork.input>["work"];

/** Null while something is still missing. */
function toWork({ own, what }: { own: OwnWork | null; what: ToGive["what"] }): Work | null {
  if (what?.kind === "readAloud") {
    return { kind: "readAloud", textId: what.id };
  }

  if (what) {
    return what.kind === "lesson"
      ? { kind: "lesson", lessonId: what.lessonId }
      : {
          itemIds: what.questions.map(({ itemId }) => itemId),
          kind: "practice",
          skillId: what.skillId,
        };
  }

  if (!own?.title.trim()) {
    return null;
  }

  const { accepts, make, prompt, rubric, texts, title } = own;

  if (make === "writing") {
    const points = rubric.filter(({ criterion }) => criterion.trim());

    return {
      kind: "writing",
      prompt,
      rubric: points,
      // An author's words are the library's to say, so only which one it is goes back.
      texts: texts
        .filter(({ text }) => text.trim())
        .map(({ text, textId, title: name }) => (textId ? { textId } : { text, title: name })),
      title,
    };
  }

  return accepts.length > 0 ? { accepts, kind: "file", prompt, title } : null;
}

/** What the form starts with: nothing, or what the library wrote for a code about writing. */
function startOwn({
  make,
  rubrics,
  task,
}: {
  make: OwnWork["make"];
  rubrics: Rubrics | null;
  task: WritingTaskContent | null;
}): OwnWork {
  const ready = rubrics?.ready.find(({ kind }) => kind === task?.kind);

  return {
    accepts: ["photo", "text"],
    make,
    prompt: task?.request ?? "",
    rubric: ready?.points ?? [],
    texts: task?.texts ?? [],
    title: task?.title ?? "",
  };
}

/** What practice will ask, for the teacher who wants to look first. */
function PracticeQuestions({
  questions,
}: Pick<Extract<ToGive["what"], { kind: "practice" }>, "questions">) {
  const t = useExtracted();

  return (
    <QuietDisclosure
      label={t({
        description: "[practice-count] Opens the questions a teacher is about to give.",
        message: "{count, plural, one {# question} other {# questions}}",
        values: { count: questions.length },
      })}
    >
      <ol className="flex list-decimal flex-col gap-2 ps-5 pt-3 text-sm">
        {questions.map(({ itemId, text }) => (
          <li key={itemId}>{text}</li>
        ))}
      </ol>
    </QuietDisclosure>
  );
}

/** What a teacher asks for in their own words, or in ours for them to change. */
function OwnParts({
  initialKind,
  onChange,
  own,
  rubrics,
}: {
  initialKind: WritingTaskContent["kind"];
  onChange: (change: Partial<OwnWork>) => void;
  own: OwnWork;
  rubrics: Rubrics | null;
}) {
  return (
    <>
      <OwnWorkFields onChange={onChange} work={own} />
      <TextsFirstFields onChange={(texts) => onChange({ texts })} texts={own.texts} />
      {rubrics && (
        <RubricFields
          initialKind={initialKind}
          onChange={(rubric) => onChange({ rubric })}
          points={own.rubric}
          rubrics={rubrics}
        />
      )}
    </>
  );
}

/** Who and by when, both already answered the way they usually are, then one press. */
export function GiveWork({
  back,
  classId,
  classSubjectId,
  forIds,
  given,
  make,
  rubrics,
  task,
}: {
  back: { href: string; label: string };
  classId: string;
  classSubjectId: string;
  /** Whom the teacher came here for, by person. */
  forIds: readonly string[];
  given: ToGive;
  make: OwnWork["make"] | null;
  /** What a text could be read for. Null for anything else. */
  rubrics: Rubrics | null;
  /** What the library has for a class to write, to start from. */
  task: WritingTaskContent | null;
}) {
  const t = useExtracted();
  const { give, isGiving, problem } = useGiveWork(classId);
  const { dueDays, students, what } = given;

  const these = students
    .filter(({ personId }) => forIds.includes(personId))
    .map(({ enrollmentId }) => enrollmentId);

  const [receivers, setReceivers] = useState<Receivers>({
    ids: these,
    kind: these.length > 0 ? "these" : "all",
  });

  const [dueOn, setDueOn] = useState<string | null>(dueDays[0] ?? null);

  const [own, setOwn] = useState<OwnWork | null>(make && startOwn({ make, rubrics, task }));

  const work = toWork({ own, what });
  const isReady = work !== null && (receivers.kind === "all" || receivers.ids.length > 0);

  if (!what && !own) {
    return (
      <PlaceChildPage back={back} title={t("Give work")}>
        <p className="text-muted-foreground text-sm">{t("Nothing to practice this with yet")}</p>
      </PlaceChildPage>
    );
  }

  const names = {
    file: t("Something to hand in"),
    writing: t({ description: "A text for students to write.", message: "Something to write" }),
  };

  return (
    <PlaceChildPage
      back={back}
      bar={
        <BottomBar note={problem && <ChangeSaveError>{problem.words}</ChangeSaveError>}>
          <EnterButton
            busy={isGiving}
            disabled={!isReady}
            onClick={() =>
              work && give({ classSubjectId, dueOn, enrollmentIds: receivers.ids, work })
            }
          >
            {t({ description: "[button] Gives the work to the students.", message: "Give it" })}
          </EnterButton>
        </BottomBar>
      }
      measure="column"
      title={what?.title ?? (own ? names[own.make] : "")}
    >
      {what?.kind === "practice" && <PracticeQuestions questions={what.questions} />}
      {what?.kind === "readAloud" && <TextPreview text={what} />}
      {own && (
        <OwnParts
          initialKind={task?.kind ?? null}
          onChange={(change) => setOwn({ ...own, ...change })}
          own={own}
          rubrics={rubrics}
        />
      )}
      <WhoChoices given={given} onPick={setReceivers} receivers={receivers} these={these} />
      <DueChoices dueOn={dueOn} given={given} onPick={setDueOn} />
    </PlaceChildPage>
  );
}
