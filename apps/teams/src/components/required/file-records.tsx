"use client";

import { type ProofRecord } from "@zoonk/core/teams/proof/inspector";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CorrectRecord } from "./correct-record";
import { RecordsTable } from "./records-table";

/** Enough to see what a line says, and all of them to find the one that's wrong. */
const FEW = 5;

/** One training's records as whoever runs it checks them before they leave. */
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
  const t = useExtracted();
  const [isWhole, setIsWhole] = useState(false);

  if (records.length === 0) {
    return null;
  }

  return (
    <>
      <RecordsTable
        name={title}
        records={isWhole ? records : records.slice(0, FEW)}
        renderAction={(record) => <CorrectRecord company={company} record={record} today={today} />}
      />
      {!isWhole && records.length > FEW && (
        <Button className="self-start" onClick={() => setIsWhole(true)} variant="outline">
          {t({
            description: "A button. Shows every record of a training, not only the first ones.",
            message: "Show all {count, number}",
            values: { count: records.length },
          })}
        </Button>
      )}
    </>
  );
}
