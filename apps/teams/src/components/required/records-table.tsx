import { type ProofRecord } from "@zoonk/core/teams/proof/inspector";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@zoonk/ui/components/table";
import { useExtracted } from "next-intl";
import {
  useLanguageName,
  useRecordDay,
  useRecordShows,
  useSignInName,
  useSignedWords,
} from "./record-words";

type RenderAction = (record: ProofRecord) => React.ReactNode;

type Column = { head: string; isDay?: boolean; read: (record: ProofRecord) => string };

/** What there is to say of a record beside its name, each under its own head. */
function useColumns(): Column[] {
  const t = useExtracted();
  const day = useRecordDay();
  const language = useLanguageName();
  const signIn = useSignInName();
  const signed = useSignedWords();

  return [
    {
      head: t({ description: "Over the days people finished a training.", message: "Done" }),
      isDay: true,
      read: ({ doneOn }) => day(doneOn),
    },
    {
      head: t({ description: "Over the days a training is good until.", message: "Good until" }),
      isDay: true,
      read: ({ validUntil }) => day(validUntil),
    },
    {
      head: t({ description: "Over whether people passed a training's test.", message: "Test" }),
      read: ({ passed }) =>
        passed
          ? t({ description: "Beside somebody who passed a course's test.", message: "Passed" })
          : "",
    },
    {
      head: t({ description: "Over how and when people signed a training.", message: "Signed" }),
      read: signed,
    },
    { head: t("Language"), read: (record) => language(record.language) },
    {
      head: t({
        description: "Over how people signed in to take a training, such as Google.",
        message: "Logged in with",
      }),
      read: ({ signedInWith, source }) => (source === "here" ? signIn(signedInWith) : ""),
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

type Shown = {
  columns: readonly Column[];
  records: readonly ProofRecord[];
  renderAction?: RenderAction;
};

/** On a phone each record is a row, its days under the name, so nothing an inspector came for is off the edge. */
function RecordRows({ columns, records, renderAction }: Shown) {
  const shows = useRecordShows();

  return (
    <ListGroup className="sm:hidden print:hidden">
      {records.map((record) => (
        <ListRow className="items-start" key={record.id}>
          <ListRowContent className="gap-1.5 py-3">
            <ListRowTitle>
              <Who record={record} />
            </ListRowTitle>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              {columns.map(
                ({ head, isDay, read }) =>
                  read(record) && (
                    <div key={head}>
                      <dt className="text-muted-foreground">{head}</dt>
                      <dd className={isDay ? "font-mono" : undefined}>{read(record)}</dd>
                    </div>
                  ),
              )}
            </dl>
            <ListRowDescription>{shows(record)}</ListRowDescription>
            {record.corrected && <Corrected why={record.corrected} />}
          </ListRowContent>
          {renderAction?.(record)}
        </ListRow>
      ))}
    </ListGroup>
  );
}

function RecordsGrid({ columns, name, records, renderAction }: Shown & { name: string }) {
  const t = useExtracted();
  const shows = useRecordShows();

  return (
    <div className="max-sm:hidden print:block">
      <Table scrollLabel={name}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("Name")}</TableHead>
            {columns.map(({ head }) => (
              <TableHead key={head}>{head}</TableHead>
            ))}
            {renderAction && <TableHead aria-hidden="true" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.map((record) => (
            <TableRow className="break-inside-avoid align-top" key={record.id}>
              <TableCell className="min-w-44 whitespace-normal">
                <Who record={record} />
                <span className="text-muted-foreground block text-xs">{shows(record)}</span>
                {record.corrected && <Corrected why={record.corrected} />}
              </TableCell>
              {columns.map(({ head, isDay, read }) => (
                <TableCell className={isDay ? "font-mono text-xs" : "text-xs"} key={head}>
                  {read(record)}
                </TableCell>
              ))}
              {renderAction && (
                <TableCell className="py-1 text-end">{renderAction(record)}</TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** One line for each record, with what it shows and how that person signed in. A column nobody fills isn't there. */
export function RecordsTable({
  name,
  records,
  renderAction,
}: {
  name: string;
  records: readonly ProofRecord[];
  /** What whoever runs training can do with a record. Nobody else gets anything. */
  renderAction?: RenderAction;
}) {
  const columns = useColumns().filter(({ read }) => records.some((record) => read(record) !== ""));
  const shown = { columns, records, renderAction };

  return (
    <>
      <RecordRows {...shown} />
      <RecordsGrid name={name} {...shown} />
    </>
  );
}
