"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PartSheet } from "./part-sheet";
import { type Part, type PartRow } from "./part-words";

/** What only the company can say about a law's course, each one a press away. */
export function PartRows({
  company,
  part,
  rows,
  trainingId,
}: {
  company: string;
  part: Part;
  rows: PartRow[];
  trainingId: string;
}) {
  const t = useExtracted();
  const [editing, setEditing] = useState<PartRow | null>(null);
  const isMissing = rows.some((row) => row.isMissing);

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {isMissing
            ? t({
                description:
                  "Over what a company has to say before it can give a law's course, such as its policy and who to tell.",
                message: "Before you give it, say these",
              })
            : t({
                description:
                  "Over what a company said about a law's course, such as its policy and who to tell.",
                message: "What people see from you",
              })}
        </PageSectionTitle>
      </PageSectionHeader>
      <ListGroup>
        {rows.map((row) => (
          <ListRowButton chevron={false} key={row.id} onClick={() => setEditing(row)}>
            <ListRowLeading>
              <StatusMark status={row.said === null ? "todo" : "done"} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{row.label}</ListRowTitle>
              {(row.said || row.isOptional) && (
                <ListRowDescription className="line-clamp-2">
                  {row.said ??
                    t({
                      description: "Under something a company may say or leave out.",
                      message: "If you have it",
                    })}
                </ListRowDescription>
              )}
            </ListRowContent>
            <PencilIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 shrink-0 self-center"
            />
          </ListRowButton>
        ))}
      </ListGroup>
      {editing && (
        <PartSheet
          company={company}
          onClose={() => setEditing(null)}
          part={part}
          row={editing}
          trainingId={trainingId}
        />
      )}
    </PageSection>
  );
}
