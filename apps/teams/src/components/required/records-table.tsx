import { isOnlySigned } from "@/lib/record-kind";
import { type ProofRecord } from "@zoonk/core/teams/proof/inspector";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@zoonk/ui/components/table";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted, useFormatter } from "next-intl";
import { nameTeacher } from "./certificate-words";
import {
  useLanguageName,
  useRecordDay,
  useRecordShows,
  useSignInName,
  useSignedWords,
} from "./record-words";

/** `teams`: by name, where the table is of more than one. */
type TableRecord = ProofRecord & { teams?: readonly string[] };

type RenderAction = (record: ProofRecord) => React.ReactNode;

/** `isExtra`: what somebody who only asked who took it, when and by whom doesn't read. */
type Column = {
  head: string;
  isDay?: boolean;
  isExtra?: boolean;
  read: (record: TableRecord) => string;
};

/** By whom, in a few words: the teacher in a room, or us. Who added an old record isn't who taught it. */
function useTeacher(): (record: ProofRecord) => string {
  const t = useExtracted();
  const shows = useRecordShows();

  return (record) => {
    const teacher = record.taught && nameTeacher(record.taught);

    if (teacher) {
      return teacher;
    }

    if (record.source === "beforeZoonk") {
      return t({
        description:
          "In place of who taught a training, on a record from before the company used Zoonk.",
        message: "Before Zoonk",
      });
    }

    return record.source === "here" && !isOnlySigned(record) ? "Zoonk" : shows(record);
  };
}

function useColumns({ isShort }: { isShort: boolean }): Column[] {
  const t = useExtracted();
  const day = useRecordDay();
  const language = useLanguageName();
  const signIn = useSignInName();
  const signed = useSignedWords();
  const teacher = useTeacher();
  const locale = useAppLocale();
  const format = useFormatter();

  const columns: Column[] = [
    {
      head: t({ description: "Over the teams people are in, by name.", message: "Team" }),
      read: ({ teams = [] }) => format.list(teams, { type: "unit" }),
    },
    {
      head: t({
        description:
          "Over which of the people a law names somebody took a class as, such as “Whoever answers alarms”.",
        message: "Trained as",
      }),
      read: ({ trainedAs }) => trainedAs?.[locale] ?? trainedAs?.en ?? "",
    },
    {
      head: t({
        description: "[completion-status] Over the days people finished a training.",
        id: "studyItemDone",
        message: "Done",
      }),
      isDay: true,
      read: ({ doneOn }) => day(doneOn),
    },
    {
      head: t({ description: "Over the days a training is good until.", message: "Good until" }),
      isDay: true,
      read: ({ validUntil }) => day(validUntil),
    },
    ...(isShort
      ? [
          {
            head: t({
              description: "Label of a field: the person who taught a training in a room.",
              message: "Taught by",
            }),
            read: teacher,
          },
        ]
      : []),
    {
      head: t({
        description: "[step-kind] Over whether people passed a training's test.",
        id: "trainingTest",
        message: "Test",
      }),
      isExtra: true,
      read: ({ passed }) =>
        passed
          ? t({ description: "Beside somebody who passed a course's test.", message: "Passed" })
          : "",
    },
    {
      head: t({ description: "Over how and when people signed a training.", message: "Signed" }),
      isExtra: true,
      read: signed,
    },
    {
      head: t({
        description: "[language-label] Over the language somebody took a training in.",
        message: "Language",
      }),
      isExtra: true,
      read: (record) => language(record.language),
    },
    {
      head: t({
        description: "Over how people signed in to take a training, such as Google.",
        message: "Logged in with",
      }),
      isExtra: true,
      read: ({ signedInWith }) => signIn(signedInWith),
    },
  ];

  return columns.filter(({ isExtra }) => !isShort || !isExtra);
}

function Who({ record }: { record: ProofRecord }) {
  const { name, number } = record;

  return (
    <>
      <span className="font-medium">{name}</span>
      {number && <span className="text-muted-foreground ms-2 font-mono text-xs">{number}</span>}
    </>
  );
}

function Corrected({ why }: { why: string }) {
  const t = useExtracted();

  return (
    <span className="block text-xs">
      {t({
        description:
          "Under a record that takes the place of a wrong one. {why} is what was wrong, in somebody's words.",
        message: "Corrected: {why}",
        values: { why },
      })}
    </span>
  );
}

/**
 * On a phone each line stands on its own, its days under the name, so nothing an inspector came for
 * is off the edge.
 */
export function RecordsTable({
  isShort = false,
  name,
  records,
  renderAction,
}: {
  /** Who, when, until when and by whom, and nothing else that was kept. */
  isShort?: boolean;
  name: string;
  records: readonly TableRecord[];
  /** Only whoever runs training can do something with a record. */
  renderAction?: RenderAction;
}) {
  const t = useExtracted();
  const shows = useRecordShows();

  const columns = useColumns({ isShort }).filter(({ read }) =>
    records.some((record) => read(record) !== ""),
  );

  return (
    <Table className="max-sm:block" scrollLabel={name}>
      <TableHeader className="max-sm:sr-only">
        <TableRow>
          <TableHead>
            {t({ description: "[profile-or-buddy-name] Over people's names.", message: "Name" })}
          </TableHead>
          {columns.map(({ head }) => (
            <TableHead className="print:whitespace-normal" key={head}>
              {head}
            </TableHead>
          ))}
          {renderAction && <TableHead aria-hidden="true" />}
        </TableRow>
      </TableHeader>
      <TableBody className="max-sm:block">
        {records.map((record) => (
          <TableRow
            className="relative break-inside-avoid align-top max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-4 max-sm:gap-y-2 max-sm:py-3"
            key={record.id}
          >
            <TableCell className="whitespace-normal max-sm:col-span-2 max-sm:p-0 max-sm:pe-10 sm:min-w-44 print:min-w-0">
              <Who record={record} />
              {!isShort && (
                <span className="text-muted-foreground block text-xs">{shows(record)}</span>
              )}
              {record.corrected && <Corrected why={record.corrected} />}
            </TableCell>
            {columns.map(({ head, isDay, read }) => (
              <TableCell
                className={cn(
                  "max-sm:before:text-muted-foreground text-xs max-sm:p-0 max-sm:whitespace-normal max-sm:before:block max-sm:before:font-sans max-sm:before:content-[attr(data-head)] max-sm:empty:hidden print:whitespace-normal",
                  isDay && "font-mono",
                )}
                data-head={head}
                key={head}
              >
                {read(record)}
              </TableCell>
            ))}
            {/* The button is pressed from a little past its edge, which the table would scroll for. */}
            {renderAction && (
              <TableCell className="py-1 text-end max-sm:absolute max-sm:inset-e-0 max-sm:top-1.5 max-sm:p-0 sm:last:pr-2">
                {renderAction(record)}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
