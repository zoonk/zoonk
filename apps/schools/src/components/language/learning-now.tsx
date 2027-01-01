"use client";

import { Door, Doors } from "@/components/look/doors";
import { SchoolCover } from "@/components/look/school-cover";
import { useChange } from "@/lib/use-change";
import { type seeLanguageStudent } from "@zoonk/core/schools/language/placement";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { moveLanguageAction } from "./actions";
import { type WeekStudent, weeklyShare } from "./week";

type Place = z.output<typeof seeLanguageStudent.output>;

const BAR_HEIGHT_PERCENT = 75;

function PracticeDays({ days }: Pick<WeekStudent, "days">) {
  const locale = useAppLocale();
  const t = useExtracted();
  const most = Math.max(60, ...days.map((day) => day.seconds));

  return (
    <ol className="flex w-full max-w-sm items-end gap-2">
      {days.map(({ date, seconds }) => {
        const weekday = formatIsoDate({ isoDate: date, locale, role: "weekday", today: date });
        const minutes = String(Math.floor(seconds / 60));

        return (
          <li key={date} className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <span className="sr-only">{t("{weekday}, {minutes} min", { minutes, weekday })}</span>
            <span className="flex w-full items-end justify-center" aria-hidden="true">
              {seconds > 0 ? (
                <span className="flex h-24 w-full flex-col items-center justify-end gap-1">
                  <span className="text-xs font-medium tabular-nums">
                    {seconds < 60 ? t("<1") : minutes}
                  </span>
                  <span
                    className="bg-primary min-h-1 w-2/3 rounded-md"
                    style={{ height: `${(seconds / most) * BAR_HEIGHT_PERCENT}%` }}
                  />
                </span>
              ) : (
                <span className="bg-muted h-1 w-2/3 rounded-md" />
              )}
            </span>
            <span aria-hidden="true" className="text-muted-foreground text-xs">
              {weekday.slice(0, 1)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** How much of what they were asked for. It's what the page is about. */
function WeekTitle({
  student: { minutes, target },
  from,
}: {
  student: WeekStudent;
  from?: string;
}) {
  const t = useExtracted();
  const format = useFormatIsoDate();
  const values = { minutes: String(minutes), target: String(target) };

  if (from) {
    const date = format(from);

    return target
      ? t("{minutes} of {target} minutes the week of {date}", { ...values, date })
      : t("{minutes} minutes the week of {date}", { date, minutes: values.minutes });
  }

  return target
    ? t("{minutes} of {target} minutes this week", values)
    : t("{minutes} minutes this week", { minutes: values.minutes });
}

export function LearningNow({
  classSubjectId,
  courseId,
  place,
  student,
  canTeach,
  from,
  writeHome,
}: {
  classSubjectId: string;
  courseId: string;
  place: Place | null;
  student: WeekStudent;
  canTeach: boolean;
  from?: string;
  /** Writes to their family, for somebody who did less than they were asked. Null where nobody there hears. */
  writeHome: string | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [edit, setEdit] = useState(false);
  const [previous, setPrevious] = useState<string | null>();
  const { personId, name } = student;
  const current = place?.chapters.find((one) => one.id === place.chapterId);
  const path = `/classes/language/${classSubjectId}`;
  const title = t("Start {name} somewhere else", { name: name.short });

  function move(chapterId: string | null, undo = false) {
    if (pending) {
      return;
    }

    change(() => moveLanguageAction({ chapterId, classSubjectId, courseId, personId }), {
      onDone: ({ before }) => {
        setPrevious(undo ? undefined : before);
        setEdit(false);
        router.refresh();
      },
    });
  }

  return (
    <PlaceChildPage
      back={{ href: from ? `${path}?week=${from}` : path, label: t("Minutes a week") }}
      title={edit ? title : name.full}
      actions={
        canTeach &&
        place &&
        !edit && (
          <TaskHeaderMenu>
            <DropdownMenuItem onClick={() => setEdit(true)}>
              <MapPinIcon aria-hidden="true" />
              {title}
            </DropdownMenuItem>
          </TaskHeaderMenu>
        )
      }
    >
      {edit && place ? (
        <>
          <Doors>
            {place.chapters.map(({ id, picture, title: chapter }) => (
              <Door
                key={id}
                isPicked={id === current?.id}
                picture={picture}
                title={chapter}
                open={{ onClick: () => move(id) }}
              />
            ))}
          </Doors>
          <Button variant="ghost" onClick={() => setEdit(false)}>
            {t("Cancel")}
          </Button>
        </>
      ) : (
        <>
          <CoverShelf>
            <SchoolCover
              ground="language"
              title={<WeekTitle student={student} from={from} />}
              line={
                current &&
                t({
                  description:
                    "Under how many minutes a student practiced: {title} is the part of their language course they're at.",
                  message: "Working on: {title}",
                  values: { title: current.title },
                })
              }
              art={
                <PersonFace
                  size={108}
                  person={{ id: personId, name: name.full }}
                  share={weeklyShare(student)}
                />
              }
              actions={
                previous === undefined ? (
                  writeHome && (
                    <EnterLink href={writeHome} size="lg">
                      {t({
                        description: "[button] Writes a message to one student's family.",
                        message: "Write to their family",
                      })}
                    </EnterLink>
                  )
                ) : (
                  <Button busy={pending} onClick={() => move(previous, true)}>
                    {t("Undo")}
                  </Button>
                )
              }
            />
          </CoverShelf>
          <PracticeDays days={student.days} />
        </>
      )}
    </PlaceChildPage>
  );
}
