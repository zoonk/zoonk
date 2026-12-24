import { type ProofRecord } from "@zoonk/core/teams/proof/inspector";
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

function RecordRow({ record, renderAction }: { record: ProofRecord; renderAction?: RenderAction }) {
  const t = useExtracted();
  const day = useRecordDay();
  const language = useLanguageName();
  const signIn = useSignInName();
  const signed = useSignedWords();
  const shows = useRecordShows();
  const { corrected, doneOn, name, number, passed, source, validUntil } = record;

  return (
    <TableRow className="break-inside-avoid align-top">
      <TableCell className="min-w-44 whitespace-normal">
        <span className="font-medium">{name}</span>
        {number && <span className="text-muted-foreground ms-2 font-mono text-xs">{number}</span>}
        <span className="text-muted-foreground block text-xs">{shows(record)}</span>
        {corrected && (
          <span className="block text-xs">
            {t({
              description:
                "Under a record that takes the place of a wrong one. {why} is what was wrong, in somebody's words.",
              message: "Corrected: {why}",
              values: { why: corrected },
            })}
          </span>
        )}
      </TableCell>
      <TableCell className="font-mono text-xs">{day(doneOn)}</TableCell>
      <TableCell className="font-mono text-xs">{day(validUntil)}</TableCell>
      <TableCell className="text-xs">
        {passed &&
          t({ description: "Beside somebody who passed a course's test.", message: "Passed" })}
      </TableCell>
      <TableCell className="text-xs">{signed(record)}</TableCell>
      <TableCell className="text-xs">{language(record.language)}</TableCell>
      <TableCell className="text-xs">{source === "here" && signIn(record.signedInWith)}</TableCell>
      {renderAction && <TableCell className="py-1 text-end">{renderAction(record)}</TableCell>}
    </TableRow>
  );
}

/** One line for each record, with what it shows and how that person signed in. */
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
  const t = useExtracted();

  const heads = [
    t("Name"),
    t({ description: "Over the days people finished a training.", message: "Done" }),
    t({ description: "Over the days a training is good until.", message: "Good until" }),
    t({ description: "Over whether people passed a training's test.", message: "Test" }),
    t({ description: "Over how and when people signed a training.", message: "Signed" }),
    t("Language"),
    t({
      description: "Over how people signed in to take a training, such as Google.",
      message: "Signed in with",
    }),
  ];

  return (
    <Table scrollLabel={name}>
      <TableHeader>
        <TableRow>
          {heads.map((head) => (
            <TableHead key={head}>{head}</TableHead>
          ))}
          {renderAction && <TableHead aria-hidden="true" />}
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((record) => (
          <RecordRow key={record.id} record={record} renderAction={renderAction} />
        ))}
      </TableBody>
    </Table>
  );
}
