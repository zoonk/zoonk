"use client";

import { useRoleName } from "@/components/people/role-name";
import { useAreaNames } from "@/components/roles/use-area-names";
import { getTimeOfDay } from "@/lib/school-clock";
import { SCHOOL_AREAS, type SchoolArea } from "@zoonk/core/schools/access/areas";
import { type seeHistory } from "@zoonk/core/schools/history/see-history";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { cn } from "@zoonk/ui/lib/utils";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { EyeIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useHistoryWords } from "./use-history-words";

type HistoryRow = z.output<typeof seeHistory.output>["rows"][number];

function isArea(area: string): area is SchoolArea {
  return area in SCHOOL_AREAS;
}

type Said = HistoryRow["students"][number]["after"];

/** A grade as its reader writes numbers, and a code in their language when the school's place has it there. */
function useSaid(languages: string[]) {
  const format = useFormatNumber();
  const language = useAppLocale();

  return (said: Said): string => {
    if (typeof said === "number") {
      return format(said);
    }

    return typeof said === "string" ? said : readName({ language, languages, name: said });
  };
}

/** What was there, struck, and what's there now. */
function Change({ after, before }: { after: string; before: string }) {
  return (
    <span className="font-mono text-xs wrap-anywhere">
      {before && <del className="text-muted-foreground">{before}</del>} {after}
    </span>
  );
}

function Changes({
  about,
  changes,
  languages,
  students,
}: Pick<HistoryRow, "changes" | "students"> & {
  /** Whom the row is about, already named in it. */
  about: string | null;
  languages: string[];
}) {
  const nameRole = useRoleName();
  const say = useSaid(languages);
  const [only, ...others] = students;

  if (only) {
    return others.length === 0 && <Change after={say(only.after)} before={say(only.before)} />;
  }

  const news = changes.filter(({ after, before }) => before !== "" || after !== about);

  return news.map(({ after, before, isRole }) => {
    const [was = "", is = ""] = [before, after].map((value) =>
      isRole && typeof value === "string" ? nameRole(value) : say(value),
    );

    return <Change after={is} before={was} key={`${before} ${after}`} />;
  });
}

/** The test, when a change is all about one. */
function findSharedTitle(students: HistoryRow["students"]): string | null {
  const [title = null, ...others] = new Set(students.map((one) => one.title));
  return others.length === 0 ? title : null;
}

/** Each student of a change saved for several at once. */
function Students({ languages, students }: Pick<HistoryRow, "students"> & { languages: string[] }) {
  const say = useSaid(languages);
  const isOneTest = findSharedTitle(students) !== null;

  return (
    <ul className="flex flex-col gap-1.5 ps-11 pb-3 text-sm">
      {students.map(({ after, before, id, name, title }) => (
        <li className="flex flex-wrap items-center gap-x-3" key={id}>
          <FactSegments facts={[name, !isOneTest && title]} />
          <Change after={say(after)} before={say(before)} />
        </li>
      ))}
    </ul>
  );
}

type RowProps = { languages: string[]; marks: string; row: HistoryRow; school: string };

/** Whose it is, what it was and, for a grade, of which test. */
function useRowFacts({ marks, row, school }: Omit<RowProps, "languages">) {
  const t = useExtracted();
  const areas = useAreaNames(marks);
  const words = useHistoryWords();
  const formatDay = useFormatIsoDate();
  const { area, capability, className, day, personName, students } = row;
  const [first] = students;
  const only = students.length === 1 ? first : null;

  return [
    only?.name ?? personName ?? className ?? school,
    words[capability] ?? (isArea(area) ? areas[area] : area),
    findSharedTitle(students),
    day && formatDay(day),
    students.length > 1 &&
      t("{count, plural, one {# student} other {# students}}", {
        count: new Set(students.map(({ enrollmentId }) => enrollmentId)).size,
      }),
  ];
}

function RowLine({ languages, timeZone, ...props }: RowProps & { timeZone: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const facts = useRowFacts(props);
  const { action, actorName, at, changes, personName, students } = props.row;
  const Icon = action === "change" ? PencilIcon : EyeIcon;

  return (
    <>
      <ListRowLeading>
        <span className="bg-muted flex size-8 items-center justify-center rounded-full">
          <Icon aria-hidden="true" className="size-4" />
          <span className="sr-only">{action === "change" ? t("Changed") : t("Opened")}</span>
        </span>
      </ListRowLeading>
      <ListRowContent className="py-2.5">
        <span className="flex flex-wrap items-center gap-x-3">
          <ListRowTitle>
            <FactSegments facts={facts} />
          </ListRowTitle>
          <Changes about={personName} changes={changes} languages={languages} students={students} />
        </span>
        <ListRowDescription>
          {actorName || t({ description: "Done by the app's own rules.", message: "By itself" })}
        </ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>
        <time dateTime={at}>{formatTimeOfDay({ locale, time: getTimeOfDay(at, timeZone) })}</time>
      </ListRowTrailing>
    </>
  );
}

function Row(props: RowProps & { timeZone: string }) {
  const {
    languages,
    row: { students },
  } = props;

  if (students.length < 2) {
    return (
      <ListRow className="items-center">
        <RowLine {...props} />
      </ListRow>
    );
  }

  return (
    <div>
      <Collapsible>
        <CollapsibleTrigger className={cn(LIST_ROW_INTERACTIVE_CLASS, "items-center")}>
          <RowLine {...props} />
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <Students languages={languages} students={students} />
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}

/** Newest first, by the school's own days and clock. An eye opened it, a pencil changed it. */
export function HistoryRows({
  languages,
  marks,
  rows,
  school,
  timeZone,
}: {
  languages: string[];
  marks: string;
  rows: readonly HistoryRow[];
  school: string;
  timeZone: string;
}) {
  const formatDay = useFormatIsoDate();
  const days = Object.groupBy(rows, ({ at }) => getIsoDay({ now: new Date(at), timeZone }));

  return (
    <div className="flex flex-col gap-8">
      {Object.entries(days).map(([day, found = []]) => (
        <section className="flex flex-col gap-1" key={day}>
          <h2 className="text-muted-foreground text-sm">{formatDay(day, "sentence")}</h2>
          <ListGroup>
            {found.map((row) => (
              <Row
                key={row.id}
                languages={languages}
                marks={marks}
                row={row}
                school={school}
                timeZone={timeZone}
              />
            ))}
          </ListGroup>
        </section>
      ))}
    </div>
  );
}
