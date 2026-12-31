"use client";

import { type Doubt, type RowAnswer } from "@/lib/tests/pile";
import { type TestPile } from "@zoonk/core/schools/tests/see-pile";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ScanQuestion } from "./scan-question";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const LARGE_FACE = 104;

/** From here on a bubble's letter is read in the paper's color. */
const DARK = 0.5;

/** Even a light mark has to be seen beside a clean circle. */
const LEAST_SEEN = 0.12;

type Student = TestPile["students"][number];

/** How dark each was next to the darkest of the row, since some children barely press. */
function toShades(marks: readonly number[]): number[] {
  const darkest = Math.max(...marks);
  return marks.map((mark) => (darkest > 0 && mark / darkest >= LEAST_SEEN ? mark / darkest : 0));
}

/** The row as it stands on the paper, each circle as dark as it was read and each one a press. */
function PaperRow({ marks, onPick }: Pick<Doubt, "marks"> & { onPick: (choice: number) => void }) {
  const t = useExtracted();

  return (
    <div
      aria-label={t("The row on the paper")}
      className="flex justify-between gap-2 rounded-2xl border border-[#dcd6c6] bg-[#f7f4ec] p-4 forced-color-adjust-none sm:justify-around sm:p-7"
      role="group"
    >
      {toShades(marks).map((shade, choice) => (
        <button
          className={cn(
            "focus-visible:ring-ring/50 press grid aspect-square w-full max-w-20 min-w-0 place-items-center rounded-full border-2 border-[#33302a] text-xl font-semibold text-[#33302a] outline-none focus-visible:ring-[3px]",
            shade >= DARK && "text-[#f7f4ec]",
          )}
          key={LETTERS[choice]}
          onClick={() => onPick(choice)}
          style={{ backgroundColor: `rgb(51 48 42 / ${shade})` }}
          type="button"
        >
          {LETTERS[choice]}
        </button>
      ))}
    </div>
  );
}

/** One row nobody could be sure of. The paper is in the teacher's hand, and only they know what it says. */
export function AskRow({
  doubt: { marks, number },
  onForget,
  onRow,
  place,
  student,
}: {
  doubt: Doubt;
  onForget: () => void;
  onRow: (row: { answer: RowAnswer; number: number }) => void;
  place: { current: number; of: number };
  student: Student | undefined;
}) {
  const t = useExtracted();

  return (
    <ScanQuestion
      footer={
        <Button onClick={onForget} size="xl" variant="outline">
          {t({
            description: "[button] Puts a paper test back in front of the camera.",
            message: "Read it again",
          })}
        </Button>
      }
      place={place}
      student={student}
      title={t("Question {number, number}: which one is it?", { number })}
    >
      <PaperRow marks={marks} onPick={(answer) => onRow({ answer, number })} />
      <div className="grid grid-cols-2 gap-3">
        <Button
          className="h-14 text-base"
          onClick={() => onRow({ answer: null, number })}
          variant="outline"
        >
          {t({
            description: "[answer-status] A question a student didn't answer.",
            message: "Blank",
          })}
        </Button>
        <Button
          className="h-14 text-base"
          onClick={() => onRow({ answer: "both", number })}
          variant="outline"
        >
          {t({
            description: "[button] A student marked two answers to one question and meant both.",
            message: "Both",
          })}
        </Button>
      </div>
    </ScanQuestion>
  );
}

/** A sheet printed with no name on it, or a name the class doesn't have anymore. */
export function AskOwner({
  nameStrip,
  onForget,
  onOwner,
  students,
}: {
  nameStrip: string | null;
  onForget: () => void;
  onOwner: (enrollmentId: string) => void;
  students: TestPile["students"];
}) {
  const t = useExtracted();

  return (
    <ScanQuestion
      footer={
        <Button onClick={onForget} size="xl" variant="outline">
          {t("Skip this one")}
        </Button>
      }
      title={t("Whose is this?")}
    >
      {nameStrip && (
        // oxlint-disable-next-line next/no-img-element -- It's in this page's memory and has no address.
        <img
          alt={t("The top of the sheet")}
          className="ring-border h-24 w-full rounded-2xl bg-white object-contain ring-1 ring-inset"
          src={nameStrip}
        />
      )}
      <FaceWall aria-label={t("Students")} className="justify-between">
        {students.map(({ enrollmentId, name, personId }) => (
          <FaceWallPerson
            key={enrollmentId}
            label={name.short}
            open={{ onClick: () => onOwner(enrollmentId) }}
            person={{ id: personId, name: name.full }}
          />
        ))}
      </FaceWall>
    </ScanQuestion>
  );
}

/** Nothing is marked on it. Someone who wasn't there gets no zero for that. */
export function AskBlank({
  onBlank,
  onLeaveOut,
  student,
}: {
  onBlank: () => void;
  onLeaveOut: () => void;
  student: Student | undefined;
}) {
  const t = useExtracted();
  const name = student?.name.short ?? "";

  return (
    <ScanQuestion
      art={
        student && (
          <PersonFace
            isNamed
            person={{ id: student.personId, name: student.name.full }}
            size={LARGE_FACE}
          />
        )
      }
      line={t("Nothing is marked on this one")}
      title={t({
        description: "About a paper test with nothing on it. {name} is the student.",
        message: "Was {name} here?",
        values: { name },
      })}
    >
      <div className="grid grid-cols-2 gap-3">
        <Button className="h-16 text-base" onClick={onLeaveOut} variant="outline">
          {t({ description: "A student who missed the test.", message: "Wasn’t here" })}
        </Button>
        <Button className="h-16 text-base" onClick={onBlank} variant="outline">
          {t({
            description: "A student who was there and answered nothing.",
            message: "Left it blank",
          })}
        </Button>
      </div>
    </ScanQuestion>
  );
}
