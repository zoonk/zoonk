"use client";

import { SortableList } from "@zoonk/learn/_components/sortable-list";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePersonTabNames } from "../use-person-tab-names";
import { useSkillName } from "../use-skill-words";
import { EditSheet } from "./edit-sheet";
import { orderPageRowsAction } from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { type SortedSection, sortSection } from "./page-edits";

/** Fingers, a mouse and the arrow keys all move a row here. Jobs go by their dates. */
export function OrderSheet({ onClose, section }: { onClose: () => void; section: SortedSection }) {
  const t = useExtracted();
  const names = usePersonTabNames();
  const getSkillName = useSkillName();
  const { page } = useOwnPage();
  const { isPending, save } = usePageSave();

  const [items, setItems] = useState(() =>
    section === "skills"
      ? page.skills.map((skill) => ({ id: skill.id, label: getSkillName(skill) }))
      : page[section].map(({ id, title }) => ({ id, label: title })),
  );

  return (
    <EditSheet
      isBusy={isPending}
      isReady
      startsTyping={false}
      onClose={onClose}
      onSave={() => {
        const ids = items.map(({ id }) => id);

        save({
          action: () => orderPageRowsAction({ ids, section }),
          edit: sortSection({ ids, section }),
          onSaved: onClose,
        });
      }}
      title={t({
        description: "Over a list somebody puts in the order they want.",
        message: "Change the order",
      })}
    >
      <SortableList
        items={items}
        label={names[section]}
        onReorder={(ids) =>
          setItems((current) => ids.flatMap((id) => current.find((item) => item.id === id) ?? []))
        }
        renderItem={({ label }) => <span className="min-w-0 self-center">{label}</span>}
      />
    </EditSheet>
  );
}
