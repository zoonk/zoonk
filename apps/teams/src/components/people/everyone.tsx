"use client";

import { useRoleName } from "@/components/app/use-role-name";
import { toFacePerson } from "@/components/look/to-face-person";
import { findMorePeopleAction } from "@/lib/actions/company-actions";
import { getPersonPath } from "@/lib/lead-paths";
import { type listPeople } from "@zoonk/core/teams/people/list-people";
import { CHIP_CLASS } from "@zoonk/learn/_components/chip";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useFormatIsoDate, useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { daysBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { formatWeekdayName } from "@zoonk/utils/date-format";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { type z } from "zod";
import { usePicking } from "./picking";

type Page = z.output<typeof listPeople.output>;
type Person = Page["people"][number];

const FACE_SIZE = 44;
const DAYS_BY_NAME = 7;

/** So the next ones are there before the last row is, and never with the page itself. */
const AHEAD = "300px";

const ITEM_CLASS =
  "hover:bg-muted/70 focus-visible:ring-ring/50 -mx-2 flex min-w-0 flex-1 items-center gap-3.5 rounded-lg px-2 py-2 text-start outline-none focus-visible:ring-[3px]";

/** Only that they aren't there yet. Nothing here says how anybody is doing. */
function useNote(): (person: Person) => string | null {
  const t = useExtracted();
  const locale = useAppLocale();
  const formatDate = useFormatIsoDate();
  const today = new Date(useIsoToday());

  const noteOf = ({ firstDay, hasCome }: Person): string | null => {
    if (firstDay) {
      const isNear = daysBetween(today, firstDay) < DAYS_BY_NAME;

      return t({
        description:
          "A label beside somebody new at a company. {day} is a weekday or a date, such as Thursday or Jan 15.",
        message: "Starts {day}",
        values: {
          day: isNear
            ? formatWeekdayName({ locale, weekday: firstDay.getUTCDay() })
            : formatDate(toIsoDay(firstDay)),
        },
      });
    }

    return hasCome
      ? null
      : t({
          description: "A label beside somebody of a company who never logged in.",
          message: "Invited",
        });
  };

  return noteOf;
}

function PersonWords({ person }: { person: Person }) {
  const noteOf = useNote();
  const roleName = useRoleName();
  const { groups, name, role } = person;
  const note = noteOf(person);

  const under =
    groups.map((group) => group.name).join(", ") ||
    (role === "learns" ? "" : roleName({ leads: false, role }));

  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="long-words text-sm font-medium wrap-anywhere">{name}</span>
        {under && <span className="text-muted-foreground truncate text-xs leading-5">{under}</span>}
      </span>
      {note && <span className={CHIP_CLASS}>{note}</span>}
    </>
  );
}

function PersonItem({ company, person }: { company: string; person: Person }) {
  const { isPicking, picked, setShown } = usePicking();
  const { id } = person;
  const isPicked = picked.some((one) => one.id === id);

  const face = (
    <PersonFace isNamed isPicked={isPicked} person={toFacePerson(person)} size={FACE_SIZE} />
  );

  return (
    <li className="flex min-w-0">
      {isPicking ? (
        <button
          aria-pressed={isPicked}
          className={ITEM_CLASS}
          onClick={() => setShown([person], isPicked ? [] : [id])}
          type="button"
        >
          {face}
          <PersonWords person={person} />
        </button>
      ) : (
        <LearnLink className={ITEM_CLASS} href={getPersonPath(company, id)}>
          {face}
          <PersonWords person={person} />
        </LearnLink>
      )}
    </li>
  );
}

function useMorePeople({
  company,
  next: first,
  search,
}: Pick<Page, "next"> & { company: string; search?: string }) {
  const t = useExtracted();

  const [more, setMore] = useState<{ next: string | null; people: Person[] }>({
    next: first,
    people: [],
  });

  const [isReading, startReading] = useTransition();

  const read = () => {
    const { next: after } = more;

    if (!after || isReading) {
      return;
    }

    startReading(async () => {
      const { data } = await safeAsync(() => findMorePeopleAction({ after, company, search }));

      if (data) {
        setMore((before) => ({ next: data.next, people: [...before.people, ...data.people] }));
      } else {
        showErrorToast(t("Something went wrong. Try again."));
      }
    });
  };

  return { isReading, more, read };
}

/** Under the last row. It brings the next ones once as somebody gets near it, and a press does too. */
function ListEnd({ isReading, onRead }: { isReading: boolean; onRead: () => void }) {
  const t = useExtracted();
  const end = useRef<HTMLDivElement>(null);
  const reachEnd = useEffectEvent(onRead);

  useEffect(() => {
    const { current } = end;

    if (!current) {
      return;
    }

    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          reachEnd();
        }
      },
      { rootMargin: AHEAD },
    );

    watcher.observe(current);
    return () => watcher.disconnect();
  }, []);

  return (
    <div ref={end}>
      <Button busy={isReading} onClick={onRead} variant="outline">
        {t({
          description: "A button under some of the people of a team: shows the next ones.",
          message: "Show more",
        })}
      </Button>
    </div>
  );
}

/** Everybody by name, a face each. A long list brings its next ones as somebody gets near its end. */
export function Everyone({
  company,
  next,
  people,
  search,
}: Pick<Page, "next" | "people"> & { company: string; search?: string }) {
  const { isReading, more, read } = useMorePeople({ company, next, search });

  return (
    <>
      <ul className="grid gap-x-10 gap-y-1 md:grid-cols-2 xl:grid-cols-3">
        {[...people, ...more.people].map((person) => (
          <PersonItem company={company} key={person.id} person={person} />
        ))}
      </ul>
      {more.next && <ListEnd isReading={isReading} key={more.next} onRead={read} />}
    </>
  );
}
