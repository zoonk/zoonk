"use client";

import { type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { toKey } from "./talk-key";
import { TalkItem } from "./talk-row";

/** The students somebody is on already, under the one to decide about. */
export function AgreedTalks({
  canChange,
  onChange,
  onOpen,
  onStale,
  talks,
}: {
  canChange: boolean;
  onChange: (talk: TalkRow, changed: Partial<TalkRow> | null) => void;
  onOpen: (talk: TalkRow) => void;
  onStale: () => void;
  talks: readonly TalkRow[];
}) {
  const t = useExtracted();

  return (
    talks.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Over the students of a school's weekly talk whom an adult is already helping.",
            message: "Somebody’s on it",
          })}
        </PageSectionTitle>
        <ListGroup>
          {talks.map((talk) => (
            <TalkItem
              canChange={canChange}
              key={toKey(talk)}
              onChange={(changed) => onChange(talk, changed)}
              onOpen={() => onOpen(talk)}
              onStale={onStale}
              talk={talk}
            />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
