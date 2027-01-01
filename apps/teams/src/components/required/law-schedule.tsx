"use client";

import { SettleCard } from "@/components/look/settle-card";
import { useChange } from "@/components/use-change";
import { changeLawScheduleAction } from "@/lib/actions/required-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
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

function useSaveSchedule({ company, trainingId }: { company: string; trainingId: string }) {
  const { change, pending } = useChange();

  const save = (schedule: string | null, onReady?: () => void) =>
    change(() => changeLawScheduleAction({ company, input: { schedule, trainingId } }), {
      onReady,
    });

  return { pending, save };
}

/** While nobody said which one is theirs, no date is set. */
export function ScheduleCard({
  company,
  schedules,
  trainingId,
}: {
  company: string;
  schedules: readonly Schedule[];
  trainingId: string;
}) {
  const question = useScheduleQuestion();
  const noDates = useNoDates();
  const { pending, save } = useSaveSchedule({ company, trainingId });

  return (
    <SettleCard asks line={noDates} title={question}>
      {schedules.map(({ id, words }) => (
        <Button busy={pending} key={id} onClick={() => save(id)} variant="outline">
          {words}
        </Button>
      ))}
    </SettleCard>
  );
}

/** In a training's menu, once somebody said which one is theirs. */
export function useSchedule({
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
  const [isOpen, setIsOpen] = useState(false);
  const { pending, save } = useSaveSchedule({ company, trainingId });
  const close = () => setIsOpen(false);

  return {
    label: schedules.find(({ id }) => id === picked)?.words ?? null,
    press: () => setIsOpen(true),
    sheet: isOpen && (
      <ScheduleSheet
        busy={pending}
        onClose={close}
        onPick={(schedule) => save(schedule, close)}
        picked={picked}
        schedules={schedules}
      />
    ),
  };
}
