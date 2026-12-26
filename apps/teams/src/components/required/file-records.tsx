"use client";

import { type ProofRecord } from "@zoonk/core/teams/proof/inspector";
import { CorrectRecord } from "./correct-record";
import { RecordsTable } from "./records-table";
import { useFewFirst } from "./use-few-first";

export function FileRecords({
  company,
  records,
  title,
  today,
}: {
  company: string;
  records: readonly ProofRecord[];
  title: string;
  today: string;
}) {
  const { button, shown } = useFewFirst(records);

  if (records.length === 0) {
    return null;
  }

  return (
    <>
      <RecordsTable
        name={title}
        records={shown}
        renderAction={(record) => <CorrectRecord company={company} record={record} today={today} />}
      />
      {button}
    </>
  );
}
