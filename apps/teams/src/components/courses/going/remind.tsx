"use client";

import { useSheetHost } from "@/components/app/sheet-host";
import { useDayWords } from "@/components/given/day";
import { useLeavesAt } from "@/components/hears/use-leaves-at";
import { toFacePerson } from "@/components/look/to-face-person";
import { writeToPeopleAction } from "@/components/results/lead-actions";
import { useWritten } from "@/components/results/write-to";
import { useChange } from "@/components/use-change";
import { openReminderAction } from "@/lib/actions/going-actions";
import { type Hears } from "@zoonk/core/teams/messages/who-hears";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted, useFormatter } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";

const MAX_WORDS = 1000;
/** Enough to know who it goes to at a glance. The rest open with a press. */
const FIRST_FACES = 15;

type OfCourse = { company: string; trainingId: string };

type Opened = Extract<Awaited<ReturnType<typeof openReminderAction>>, { status: "ready" }>["data"];

/** “Remind Ivy and Marcus” while they're two at most, or how many. */
export function useRemindLabel(): (toRemind: {
  names: readonly string[];
  people: number;
}) => string {
  const t = useExtracted();
  const format = useFormatter();

  return ({ names, people }) =>
    people <= names.length
      ? t({
          description:
            "A button. Opens a message to whoever hasn't finished a course. {names} is one name, or two joined by “and”.",
          message: "Remind {names}",
          values: { names: format.list(names.map((name) => name.split(" ")[0] ?? name)) },
        })
      : t({
          description: "A button. Opens a message to everybody who hasn't finished a course.",
          message: "Remind {count, plural, one {# person} other {# people}}",
          values: { count: people },
        });
}

function Message({
  company,
  onDone,
  opened: { dueOn, people, title, today, wrote },
  trainingId,
}: OfCourse & { onDone: () => void; opened: Opened }) {
  const t = useExtracted();
  const toDay = useDayWords(today);
  const toLeavesAt = useLeavesAt();
  const remindLabel = useRemindLabel();
  const { change, pending } = useChange();
  const [words, setWords] = useState(useWritten({ dueOn, minutes: null, title }, today));
  const [showsAll, setShowsAll] = useState(false);

  // One about the same thing leaves once a day, so whoever has today's isn't written to again.
  const has = new Set(wrote.filter(({ isSent }) => isSent).map(({ personId }) => personId));
  const toWrite = people.filter(({ id }) => !has.has(id));
  const shown = toWrite.length > 0 ? toWrite : people;
  const last = wrote.find(({ personId }) => people.some(({ id }) => id === personId));

  const say = ({ leavesAt }: Hears) =>
    showSuccessToast(
      leavesAt
        ? t({
            description:
              "A message was written outside people's work hours. {when} is a weekday with a time, such as “Monday at 9:00 AM”, with no preposition.",
            message: "It leaves {when}",
            values: { when: toLeavesAt(leavesAt) },
          })
        : t({ description: "A message to people was just sent.", message: "Sent" }),
    );

  return (
    <>
      <DrawerContent className="flex flex-col gap-6 pt-2">
        <div className="flex flex-col gap-2">
          <FaceWall>
            {shown.slice(0, showsAll ? undefined : FIRST_FACES).map((person) => (
              <FaceWallPerson key={person.id} person={toFacePerson(person)} />
            ))}
          </FaceWall>
          {!showsAll && shown.length > FIRST_FACES && (
            <Button
              className="w-fit"
              edge="start"
              onClick={() => setShowsAll(true)}
              variant="ghost"
            >
              {t({
                description: "A button. Shows everybody a message goes to, by name.",
                message: "See all {count, number}",
                values: { count: shown.length },
              })}
            </Button>
          )}
        </div>
        {toWrite.length > 0 && (
          <Textarea
            aria-label={t({ description: "A field with a message to people.", message: "Message" })}
            maxLength={MAX_WORDS}
            onChange={(event) => setWords(event.target.value)}
            value={words}
          />
        )}
        {last && (
          <p className="text-muted-foreground text-sm">
            {toWrite.length > 0
              ? t({
                  description:
                    "Over a message to somebody who still has a course: when the reader last wrote about it. {day} is a date, such as January 5.",
                  message: "You wrote on {day}",
                  values: { day: toDay(last.on, "sentence") },
                })
              : t({
                  description: "Everybody a message would go to got one today already.",
                  message: "You wrote to them today.",
                })}
          </p>
        )}
      </DrawerContent>
      {toWrite.length > 0 && (
        <DrawerFooter>
          <EnterButton
            busy={pending}
            disabled={words.trim() === ""}
            onClick={() =>
              change(
                () =>
                  writeToPeopleAction({
                    company,
                    input: {
                      about: { id: trainingId, kind: "training" },
                      personIds: toWrite.map(({ id }) => id),
                      words,
                    },
                  }),
                {
                  onReady: (hears) => {
                    onDone();
                    say(hears);
                  },
                },
              )
            }
            size="lg"
          >
            {remindLabel({
              names: toWrite.slice(0, 2).map(({ name }) => name),
              people: toWrite.length,
            })}
          </EnterButton>
        </DrawerFooter>
      )}
    </>
  );
}

function ReminderSheet({
  reading,
  ...ofCourse
}: OfCourse & { reading: ReturnType<typeof readReminder> }) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(true);
  const [opened, setOpened] = useState<Opened | null>(null);

  const settle = useEffectEvent((read: Opened | null) => {
    setOpened(read);

    if (!read) {
      setIsOpen(false);
      showErrorToast(t("Something went wrong. Try again."));
    }
  });

  useEffect(() => {
    void reading.then(settle);
  }, [reading]);

  return (
    <Drawer onOpenChange={setIsOpen} open={isOpen}>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Title of a sheet with a message to whoever hasn't finished a course.",
              message: "They get this",
            })}
          </DrawerTitle>
        </SheetHeader>
        {opened ? (
          <Message onDone={() => setIsOpen(false)} opened={opened} {...ofCourse} />
        ) : (
          <DrawerContent className="pt-2 pb-6">
            <RowsSkeleton lead />
          </DrawerContent>
        )}
      </DrawerPopup>
    </Drawer>
  );
}

async function readReminder({ company, trainingId }: OfCourse): Promise<Opened | null> {
  const { data } = await safeAsync(() => openReminderAction({ company, input: { trainingId } }));
  return data?.status === "ready" ? data.data : null;
}

/** Nobody is written to before the sheet named them. */
export function Remind({
  toRemind,
  ...ofCourse
}: OfCourse & { toRemind: { names: readonly string[]; people: number } }) {
  const show = useSheetHost();
  const remindLabel = useRemindLabel();

  return (
    <EnterButton
      onClick={() => show(<ReminderSheet reading={readReminder(ofCourse)} {...ofCourse} />)}
    >
      {remindLabel(toRemind)}
    </EnterButton>
  );
}
