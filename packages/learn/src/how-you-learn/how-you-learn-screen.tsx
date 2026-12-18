"use client";

import {
  type HowYouLearnView,
  MAX_SAYING_LENGTH,
  type SayingView,
} from "@zoonk/core/profile/sayings/saying-contract";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useState } from "react";
import { ChoiceRows } from "../_components/choice-rows";
import { EditTextDialog } from "../_components/edit-text-dialog";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { useChangeSaveFailed } from "../_components/save-error";
import { TextItemRow } from "../_components/text-item-row";
import { useOptimisticSave } from "../_utils/use-optimistic-save";

type LessonOrder = NonNullable<HowYouLearnView["order"]>["value"];

export type HowYouLearnActions = {
  addSaying: (text: string) => Promise<boolean>;
  editSaying: (input: { id: string; text: string }) => Promise<boolean>;
  removeSaying: (id: string) => Promise<boolean>;
  setOrder: (input: { goalId: string; order: LessonOrder }) => Promise<boolean>;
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
              message: "Add how you learn",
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

function OrderSection({
  onChange,
  order,
}: {
  onChange: (order: LessonOrder) => void;
  order: NonNullable<HowYouLearnView["order"]>;
}) {
  const t = useExtracted();
  const titleId = "how-you-learn-order";

  return (
    <PageSection aria-labelledby={titleId}>
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>{order.goalTitle}</PageSectionTitle>
      </PageSectionHeader>

      <ChoiceRows
        choices={[
          {
            label: t({
              description:
                "A way to order a course's lessons: each starts with something to decide or try, then explains it.",
              message: "Try it first",
            }),
            value: "tryFirst",
          },
          {
            label: t({
              description:
                "A way to order a course's lessons: each explains the idea before the learner decides or tries something.",
              message: "Explain it first",
            }),
            value: "explainFirst",
          },
        ]}
        label={t({
          description:
            "Names the choice of how a course's lessons are ordered, for screen readers.",
          message: "How lessons start",
        })}
        onChange={onChange}
        value={order.value}
      />

      {order.followsStudy && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under the choice of how lessons start: until the learner picks, the app may change it from how they study.",
            message: "Follows how you study",
          })}
        </p>
      )}
    </PageSection>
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
  const [order, setOptimisticOrder] = useOptimistic(view.order);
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

        <li className="contents">
          <AddSayingRow
            onAdd={(text) => saveFromSheet({ kind: "add", text }, () => actions.addSaying(text))}
          />
        </li>
      </ListGroup>

      {order && (
        <OrderSection
          onChange={(value) =>
            run(
              () => setOptimisticOrder({ ...order, followsStudy: false, setBy: "learner", value }),
              () => actions.setOrder({ goalId: order.goalId, order: value }),
            )
          }
          order={order}
        />
      )}
    </div>
  );
}
