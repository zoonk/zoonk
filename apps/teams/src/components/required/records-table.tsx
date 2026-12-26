import { type ProofRecord } from "@zoonk/core/teams/proof/inspector";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatRange } from "@zoonk/learn/_utils/range";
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
import {
  useLanguageName,
  useRecordDay,
  useRecordShows,
  useSignInName,
  useSignedWords,
} from "./record-words";

type RenderAction = (record: ProofRecord) => React.ReactNode;

type Column = { head: string; isDay?: boolean; read: (record: ProofRecord) => string };

/** By a text's hash, its place in the file that has them all. */
export type TextNumbers = ReadonlyMap<string, number>;

const NO_TEXTS: TextNumbers = new Map();

/** Numbers that follow each other are one range. */
function toRuns(numbers: readonly number[]): { from: number; to: number }[] {
  const all = new Set(numbers);
  const ends = numbers.filter((number) => !all.has(number + 1));

  return numbers
    .filter((number) => !all.has(number - 1))
    .map((from, index) => ({ from, to: ends[index] ?? from }));
}

function useSignedText(numberOf: TextNumbers): (record: ProofRecord) => string {
  const t = useExtracted();
  const signed = useSignedWords();

  return (record) => {
    const number = numberOf.get(record.signed?.textHash ?? "");

    return number
      ? t({
          description:
            "How and when somebody signed a policy, such as “June 1, 2026, with a tap”, and the number of the text they signed, which is further down.",
          message: "{signed}, text {number, number}",
          values: { number, signed: signed(record) },
        })
      : signed(record);
  };
}

/** What they signed is named beside the signature. */
function useTaughtTexts(numberOf: TextNumbers): (record: ProofRecord) => string {
  const format = useFormatter();
  const formatRange = useFormatRange();

  return ({ signed, textHashes }) => {
    const numbers = textHashes
      .filter((hash) => hash !== signed?.textHash)
      .flatMap((hash) => numberOf.get(hash) ?? [])
      .toSorted((a, b) => a - b);

    return toRuns(numbers)
      .map(({ from, to }) => formatRange(format.number(from), format.number(to)))
      .join(", ");
  };
}

function useColumns(numberOf: TextNumbers): Column[] {
  const t = useExtracted();
  const day = useRecordDay();
  const language = useLanguageName();
  const signIn = useSignInName();
  const signed = useSignedText(numberOf);
  const texts = useTaughtTexts(numberOf);
  const locale = useAppLocale();

  return [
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
    {
      head: t({
        description: "[step-kind] Over whether people passed a training's test.",
        id: "trainingTest",
        message: "Test",
      }),
      read: ({ passed }) =>
        passed
          ? t({ description: "Beside somebody who passed a course's test.", message: "Passed" })
          : "",
    },
    {
      head: t({ description: "Over how and when people signed a training.", message: "Signed" }),
      read: signed,
    },
    {
      head: t({
        description: "Over the numbers of the texts people were taught, which are further down.",
        message: "Texts",
      }),
      read: texts,
    },
    {
      head: t({
        description: "[language-label] Over the language somebody took a training in.",
        message: "Language",
      }),
      read: (record) => language(record.language),
    },
    {
      head: t({
        description: "Over how people signed in to take a training, such as Google.",
        message: "Logged in with",
      }),
      read: ({ signedInWith }) => signIn(signedInWith),
    },
  ];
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
  name,
  numberOf = NO_TEXTS,
  records,
  renderAction,
}: {
  name: string;
  /** Only where the texts are there too. */
  numberOf?: TextNumbers;
  records: readonly ProofRecord[];
  /** Only whoever runs training can do something with a record. */
  renderAction?: RenderAction;
}) {
  const t = useExtracted();
  const shows = useRecordShows();

  const columns = useColumns(numberOf).filter(({ read }) =>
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
              <span className="text-muted-foreground block text-xs">{shows(record)}</span>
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
