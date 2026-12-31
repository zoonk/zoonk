"use client";

import { FaceGrid, FaceTile } from "@/components/look/face-grid";
import { type TileTone } from "@/components/look/student-tile";
import { type AskedQuestion, type RoomQuestion, type RoomStudent } from "@/lib/room/room-run";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useChoices } from "./use-choices";

type Answered = { choice: number; enrollmentId: string };

function PickAnswer({
  onAnswer,
  question,
  student: { enrollmentId, name },
}: {
  onAnswer: (answer: Answered) => void;
  question: RoomQuestion;
  student: RoomStudent;
}) {
  return (
    <div aria-label={name.full} className="flex w-full items-center gap-2" role="group">
      <span className="min-w-0 flex-1 truncate text-base font-medium">{name.short}</span>
      {useChoices(question).map(({ letter, text }, choice) => (
        <Button
          aria-label={`${letter}, ${text}`}
          className="size-11 text-base"
          key={letter}
          onClick={() => onAnswer({ choice, enrollmentId })}
          variant="outline"
        >
          {letter}
        </Button>
      ))}
    </div>
  );
}

function StudentFace({
  hasAnswered,
  isPicked,
  onPick,
  student: { enrollmentId, name, personId },
}: {
  hasAnswered: boolean;
  isPicked: boolean;
  onPick: () => void;
  student: RoomStudent;
}) {
  const said: TileTone = hasAnswered ? "solid" : "plain";

  return (
    <FaceTile
      checked={hasAnswered}
      id={enrollmentId}
      mark={hasAnswered && <CheckIcon aria-hidden="true" />}
      name={name}
      onPress={onPick}
      personId={personId}
      tone={isPicked ? "outline" : said}
    />
  );
}

/**
 * Who has answered, and a tap for whoever has no card, holds a covered one or can't hold it up. It shows that
 * someone answered and never what.
 */
export function TapStudents({
  asked,
  onAnswer,
  onClose,
  question,
  startId,
  students,
}: {
  asked: AskedQuestion;
  onAnswer: (answer: Answered) => void;
  onClose: () => void;
  question: RoomQuestion;
  /** Opened on this student, and closed once they're answered for. */
  startId: string | null;
  students: readonly RoomStudent[];
}) {
  const t = useExtracted();
  const [pickedId, setPickedId] = useState(startId);
  const picked = students.find(({ enrollmentId }) => enrollmentId === pickedId);

  const answer = (answered: Answered) => {
    onAnswer(answered);
    setPickedId(null);

    if (startId) {
      onClose();
    }
  };

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Who has answered")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent>
          <FaceGrid label={t("Who has answered")}>
            {students.map((student) => (
              <StudentFace
                hasAnswered={student.enrollmentId in asked.answers}
                isPicked={student.enrollmentId === pickedId}
                key={student.enrollmentId}
                onPick={() => setPickedId(student.enrollmentId)}
                student={student}
              />
            ))}
          </FaceGrid>
        </DrawerContent>
        {picked && (
          <DrawerFooter>
            <PickAnswer onAnswer={answer} question={question} student={picked} />
          </DrawerFooter>
        )}
      </DrawerPopup>
    </Drawer>
  );
}
