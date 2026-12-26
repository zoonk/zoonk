"use client";

import { useChange } from "@/components/use-change";
import { changeLawScheduleAction } from "@/lib/actions/required-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { CalendarClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

export type Schedule = { id: string; words: string };

function useScheduleQuestion(): string {
  const t = useExtracted();

  return t({
    description:
      "A question over the ways a law treats a company, such as “10 to 49 people in shops” and “50 or more”. Each has dates of its own.",
    message: "Which is yours?",
  });
}

function useNoDates(): string {
  const t = useExtracted();

  return t({
    description:
      "Under “I don’t know yet”: Zoonk sets no date for a law until the company says which of its rules is its own.",
    message: "No dates until you say",
  });
}

function ScheduleAnswer({
  busy,
  detail,
  isPicked,
  onPress,
  words,
}: {
  busy: boolean;
  detail: string | null;
  isPicked: boolean;
  onPress: () => void;
  words: string;
}) {
  return (
    <ListRowButton
      aria-current={isPicked || undefined}
      chevron={false}
      disabled={busy}
      onClick={onPress}
    >
      <ListRowContent>
        <ListRowTitle>{words}</ListRowTitle>
        {detail && <ListRowDescription>{detail}</ListRowDescription>}
      </ListRowContent>
    </ListRowButton>
  );
}

/** In the law's own conditions, and one press is the answer. */
export function ScheduleSheet({
  busy,
  onClose,
  onPick,
  picked,
  schedules,
}: {
  busy: boolean;
  onClose: () => void;
  onPick: (schedule: string | null) => void;
  /** Left out before anybody answered. */
  picked?: string | null;
  schedules: readonly Schedule[];
}) {
  const t = useExtracted();
  const question = useScheduleQuestion();
  const noDates = useNoDates();

  const answers = [
    ...schedules.map(({ id, words }) => ({ detail: null, id, words })),
    {
      detail: noDates,
      id: null,
      words: t({
        description: "An answer to “Which is yours?”, about the ways a law treats a company.",
        message: "I don’t know yet",
      }),
    },
  ];

  return (
    <Drawer onOpenChange={(open) => !open && !busy && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{question}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">
          <ListGroup>
            {answers.map((answer) => (
              <ScheduleAnswer
                {...answer}
                busy={busy}
                isPicked={picked === answer.id}
                key={answer.id}
                onPress={() => (picked === answer.id ? onClose() : onPick(answer.id))}
              />
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** Which one a law on the company's list goes by. While nobody said, it asks, since no date is set before. */
export function LawSchedule({
  company,
  picked,
  schedules,
  trainingId,
}: {
  company: string;
  picked: string | null;
  schedules: readonly Schedule[];
  trainingId: string;
}) {
  const question = useScheduleQuestion();
  const noDates = useNoDates();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const mine = schedules.find(({ id }) => id === picked);
  const close = () => setIsOpen(false);

  return (
    <>
      <ListGroup>
        <ListRowButton onClick={() => setIsOpen(true)}>
          <ListRowIcon>
            <CalendarClockIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{mine?.words ?? question}</ListRowTitle>
            {!mine && <ListRowDescription>{noDates}</ListRowDescription>}
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
      {isOpen && (
        <ScheduleSheet
          busy={pending}
          onClose={close}
          onPick={(schedule) =>
            change(() => changeLawScheduleAction({ company, input: { schedule, trainingId } }), {
              onReady: close,
            })
          }
          picked={picked}
          schedules={schedules}
        />
      )}
    </>
  );
}
