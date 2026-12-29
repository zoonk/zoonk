"use client";

import { type BlockedPerson } from "@zoonk/core/people/safety/block";
import { SettingRow } from "@zoonk/learn/_components/setting-rows";
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { LeavingRowsSection } from "../settings/leaving-rows-section";
import { useUnblock } from "./use-unblock";

function BlockedRow({ person: { name, photoUrl, username } }: { person: BlockedPerson }) {
  const t = useExtracted();
  const { isPending, unblock } = useUnblock(username);

  return (
    <SettingRow
      label={name}
      leading={<PersonAvatar person={{ image: photoUrl, name }} size="default" />}
    >
      <Button
        aria-label={t({
          description: "Lets the reader and somebody they blocked see each other again.",
          message: "Unblock {name}",
          values: { name },
        })}
        busy={isPending}
        onClick={unblock}
        size="lg"
        variant="outline"
      >
        {t({
          description: "Lets the reader and somebody they blocked see each other again. A button.",
          message: "Unblock",
        })}
      </Button>
    </SettingRow>
  );
}

/** The only place that still names whoever they blocked. */
export function BlockedPeopleSection({ people }: { people: readonly BlockedPerson[] }) {
  const t = useExtracted();

  return (
    <LeavingRowsSection
      title={t({
        description: "Over the people the reader blocked, in Settings, Privacy.",
        message: "Blocked people",
      })}
    >
      {people.map((person) => (
        <BlockedRow key={person.username} person={person} />
      ))}
    </LeavingRowsSection>
  );
}
