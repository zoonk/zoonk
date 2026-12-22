"use client";

import {
  type HowYouLearnView,
  MAX_SAYINGS,
  MAX_SAYING_LENGTH,
  type SayingView,
} from "@zoonk/core/profile/sayings/saying-contract";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useState } from "react";
import { EditTextDialog } from "../_components/edit-text-dialog";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { useChangeSaveFailed } from "../_components/save-error";
import { TextItemRow } from "../_components/text-item-row";
import { useOptimisticSave } from "../_utils/use-optimistic-save";

export type HowYouLearnActions = {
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

function AddSayingRow({ onAdd }: { onAdd: (text: string) => Promise<boolean> }) {
  const t = useExtracted();
  const sheet = useSayingSheet();
  const [isAdding, setIsAdding] = useState(false);

  return (
    <>
      <ListRowButton aria-haspopup="dialog" chevron={false} onClick={() => setIsAdding(true)}>
        <ListRowLeading aria-hidden="true" className="text-muted-foreground [&_svg]:size-4">
          <PlusIcon />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle className="font-normal">
            {t({
              description:
                "Opens a field where the learner writes, in their own words, how they learn best.",
              message: "Add",
            })}
          </ListRowTitle>
        </ListRowContent>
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

export function HowYouLearnScreen({
  actions,
  view,
}: {
  actions: HowYouLearnActions;
  view: HowYouLearnView;
}) {
  const t = useExtracted();
  const sheet = useSayingSheet();
  const saveFailed = useChangeSaveFailed();
  const [sayings, editSayings] = useOptimistic(view.sayings, applyEdit);
  const { run } = useOptimisticSave();

  // The sheet's save runs in a transition, which useOptimistic needs to keep the new text showing.
  const saveFromSheet = async (edit: SayingEdit, save: () => Promise<boolean>) => {
    editSayings(edit);
    const saved = await untilNavigation(save());

    if (saved === LEFT) {
      return false;
    }

    if (!saved) {
      saveFailed();
    }

    return saved;
  };

  return (
    <div className="flex flex-col gap-7" data-slot="how-you-learn">
      <ListGroup as="ul">
        {sayings.map((saying) => (
          <TextItemRow
            key={saying.id}
            onDelete={() =>
              run(
                () => editSayings({ id: saying.id, kind: "remove" }),
                () => actions.removeSaying(saying.id),
              )
            }
            onEdit={(text) =>
              saveFromSheet({ id: saying.id, kind: "edit", text }, () =>
                actions.editSaying({ id: saying.id, text }),
              )
            }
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
        ))}

        {view.sayings.length < MAX_SAYINGS && (
          <li className="contents">
            <AddSayingRow
              onAdd={(text) => saveFromSheet({ kind: "add", text }, () => actions.addSaying(text))}
            />
          </li>
        )}
      </ListGroup>
    </div>
  );
}
