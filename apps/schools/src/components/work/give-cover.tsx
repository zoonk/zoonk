"use client";

import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { type giveWork } from "@zoonk/core/schools/work/give-work";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { AudienceField } from "./audience-field";
import { DueField } from "./due-field";
import { LookFirst } from "./look-first";
import { type Audience, useAudienceWords } from "./use-audience";
import { useGiveWork } from "./use-give-work";

type Work = z.input<typeof giveWork.input>["work"];
type What = NonNullable<ToGive["what"]>;

function toWork(what: What): Work {
  switch (what.kind) {
    case "lesson":
      return { kind: "lesson", lessonId: what.lessonId };
    case "practice":
      return {
        itemIds: what.questions.map(({ itemId }) => itemId),
        kind: "practice",
        skillId: what.skillId,
      };
    case "readAloud":
      return { kind: "readAloud", textId: what.id };
    default:
      return what satisfies never;
  }
}

/** How students do it: what tells work for them from the class a teacher is about to start. */
function useHow() {
  const t = useExtracted();

  return (what: What): string => {
    switch (what.kind) {
      case "lesson":
        return t({
          description: "Under a lesson about to be given: each student does it alone.",
          message: "On their own, {minutes, number} min",
          values: { minutes: what.minutes },
        });
      case "practice":
        return t({
          description: "[class-exercises] Under the practice about to be given.",
          id: "practiceQuestions",
          message: "Practice, {count, plural, one {# question} other {# questions}}",
          values: { count: what.questions.length },
        });
      case "readAloud":
        return t("Reading aloud, {words, number} words", { words: what.words });
      default:
        return what satisfies never;
    }
  };
}

/** Whom the teacher came here for, by enrollment. Null when it's nobody in particular. */
export function toThese({
  forIds,
  students,
}: Pick<ToGive, "students"> & { forIds: readonly string[] }): Audience {
  const ids = students
    .filter(({ personId }) => forIds.includes(personId))
    .map(({ enrollmentId }) => enrollmentId);

  return ids.length > 0 ? ids : null;
}

/** One thing about to be given: whom it's for and by when are answered the usual way, so it takes one press. */
export function GiveCover({
  chip,
  classId,
  classSubjectId,
  forIds,
  given,
  isNamed = false,
  what,
}: {
  /** Another group that could have something, "1 of 3". */
  chip?: React.ReactNode;
  classId: string;
  classSubjectId: string;
  /** Whom the teacher came here for, by person. */
  forIds: readonly string[];
  given: ToGive;
  /** The page's title is its name already. */
  isNamed?: boolean;
  what: What;
}) {
  const { give, isGiving, problem } = useGiveWork({ classId, className: given.className });
  const { nameButton } = useAudienceWords(given);
  const sayHow = useHow();
  const these = toThese({ forIds, students: given.students });
  const [audience, setAudience] = useState(these);
  const [dueOn, setDueOn] = useState<string | null>(given.dueDays[0] ?? null);
  const how = sayHow(what);

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          // oxlint-disable-next-line zoonk/main-action-in-bar -- A cover holds its own button.
          <EnterButton
            busy={isGiving}
            onClick={() =>
              give({ classSubjectId, dueOn, enrollmentIds: audience ?? [], work: toWork(what) })
            }
            size="lg"
          >
            {nameButton(audience)}
          </EnterButton>
        }
        chip={chip}
        fields={
          <>
            <AudienceField audience={audience} given={given} onPick={setAudience} these={these} />
            <DueField dueOn={dueOn} given={given} onPick={setDueOn} />
          </>
        }
        ground={these ? "needed" : "next"}
        line={isNamed ? undefined : how}
        note={problem && <ChangeSaveError>{problem.words}</ChangeSaveError>}
        picture={
          (what.kind === "readAloud" ? null : what.picture) ??
          getKindPicture(what.kind === "practice" ? "practice" : what.kind)
        }
        tag={<LookFirst classId={classId} classSubjectId={classSubjectId} what={what} />}
        title={isNamed ? how : what.title}
      />
    </CoverShelf>
  );
}
