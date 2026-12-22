"use client";

import {
  MAX_SAYINGS,
  MAX_SAYING_LENGTH,
  type SayingView,
} from "@zoonk/core/profile/sayings/saying-contract";
import { RowPlus } from "@zoonk/ui/components/row-chevron";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { MessageCircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useState } from "react";
import { EditTextDialog } from "../_components/edit-text-dialog";
import { ListRow, ListRowButton } from "../_components/list-group";
import { useChangeSaveFailed } from "../_components/save-error";
import { TextItemRow } from "../_components/text-item-row";
import { type FocusTarget, useKeepFocus } from "../_utils/use-keep-focus";
import { useOptimisticSave } from "../_utils/use-optimistic-save";

export type SayingActions = {
  addSaying: (text: string) => Promise<boolean>;
  editSaying: (input: { id: string; text: string }) => Promise<boolean>;
  removeSaying: (id: string) => Promise<boolean>;
};

type SayingEdit =
  | { kind: "add"; text: string }
  | { id: string; kind: "edit"; text: string }
  | { id: string; kind: "remove" };

function applyEdit(sayings: SayingView[], edit: SayingEdit): SayingView[] {
  switch (edit.kind) {
    case "add":
      return [
        ...sayings,
        {
          createdAt: "",
          goalId: null,
          id: `new-${edit.text}`,
          source: "settings",
          text: edit.text,
        },
      ];
    case "edit":
      return sayings.map((saying) =>
        saying.id === edit.id ? { ...saying, text: edit.text } : saying,
      );
    case "remove":
      return sayings.filter((saying) => saying.id !== edit.id);
    default:
      return edit satisfies never;
  }
}

function useSayingSheet() {
  const t = useExtracted();

  return {
    label: t({
      description: "The field where the learner writes, in their own words, how they learn best.",
      message: "How you learn",
    }),
    maxLength: MAX_SAYING_LENGTH,
  };
}

/** The learner's own sentences about how they learn, changed on the screen while each change saves. */
export function useSayings({
  actions,
  sayings: saved,
  whenEmpty,
}: {
  actions: SayingActions;
  sayings: SayingView[];
  /** The control focus moves to once the last sentence goes. */
  whenEmpty: FocusTarget;
}) {
  const saveFailed = useChangeSaveFailed();
  const [sayings, editSayings] = useOptimistic(saved, applyEdit);
  const { run } = useOptimisticSave();
  const keepFocus = useKeepFocus(sayings, whenEmpty);

  // The sheet's save runs in a transition, which useOptimistic needs to keep the new text showing.
  const saveFromSheet = async (edit: SayingEdit, save: () => Promise<boolean>) => {
    editSayings(edit);
    const done = await untilNavigation(save());

    if (done === LEFT) {
      return false;
    }

    if (!done) {
      saveFailed();
    }

    return done;
  };

  return {
    addSaying: (text: string) =>
      saveFromSheet({ kind: "add", text }, () => actions.addSaying(text)),
    editSaying: (id: string, text: string) =>
      saveFromSheet({ id, kind: "edit", text }, () => actions.editSaying({ id, text })),
    /** `focusNext` is the control focus moves to once the row is gone. */
    removeSaying: (id: string, focusNext: FocusTarget) => {
      keepFocus(focusNext);

      run(
        () => editSayings({ id, kind: "remove" }),
        () => actions.removeSaying(id),
      );
    },
    sayings,
  };
}

/** Opens the sheet that adds a sentence; with no room for another, only names the ones it heads. */
export function AddSayingRow({
  children,
  count,
  onAdd,
}: {
  children: React.ReactNode;
  count: number;
  onAdd: (text: string) => Promise<boolean>;
}) {
  const t = useExtracted();
  const sheet = useSayingSheet();
  const [isAdding, setIsAdding] = useState(false);

  if (count >= MAX_SAYINGS) {
    return <ListRow>{children}</ListRow>;
  }

  return (
    <>
      <ListRowButton aria-haspopup="dialog" chevron={count > 0} onClick={() => setIsAdding(true)}>
        {children}
        {count === 0 && <RowPlus />}
      </ListRowButton>

      {isAdding && (
        <EditTextDialog
          {...sheet}
          multiline
          onClose={() => setIsAdding(false)}
          onSave={onAdd}
          placeholder={t({
            description: "An example the learner could write about how they learn best.",
            message: "Explain with football examples",
          })}
          title={t("How do you learn best?")}
          value=""
        />
      )}
    </>
  );
}

export function SayingRow({
  onDelete,
  onEdit,
  saying,
}: {
  onDelete: () => void;
  onEdit: (text: string) => Promise<boolean>;
  saying: SayingView;
}) {
  const t = useExtracted();
  const sheet = useSayingSheet();

  return (
    <TextItemRow
      leading={<MessageCircleIcon aria-hidden="true" />}
      onDelete={onDelete}
      onEdit={onEdit}
      sheet={{
        ...sheet,
        title: t({
          description:
            "Title of the sheet where the learner rewrites one sentence about how they learn.",
          message: "Edit",
        }),
      }}
      slot="saying"
      text={saying.text}
    />
  );
}
