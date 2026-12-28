"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { PAGE_TEXT_LIMITS } from "@zoonk/core/people/profile/page-limits";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { EditSheet, LabeledField } from "./edit-sheet";
import {
  removePageRowAction,
  savePageInterestAction,
  setPageVisibilityAction,
} from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { SwitchRow } from "./switch-row";
import { VerbPicker } from "./verb-picker";

type Interest = OwnPage["interests"][number];

/** One they added: its words, whether people see it, and whether the product's own page names them. */
export function InterestSheet({
  interest: opened,
  onClose,
}: {
  interest: Interest;
  onClose: () => void;
}) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const interest = page.interests.find(({ id }) => id === opened.id) ?? opened;
  const [title, setTitle] = useState(opened.title);
  const [line, setLine] = useState(opened.line ?? "");
  const [verb, setVerb] = useState(opened.verb);
  const typed = [title.trim(), line.trim()];
  const { isPending, save } = usePageSave();
  // A switch saves by itself, so the sheet can close meanwhile.
  const { save: saveSwitch } = usePageSave();
  const { id, product, productId } = interest;

  const show = (next: { isOnProductPage: boolean; isShown: boolean }) =>
    saveSwitch({
      action: () => setPageVisibilityAction({ id, section: "interests", ...next }),
      edit: (current) => ({
        ...current,
        interests: current.interests.map((row) => (row.id === id ? { ...row, ...next } : row)),
      }),
      typed,
    });

  return (
    <EditSheet
      isBusy={isPending}
      isReady={Boolean(title.trim())}
      startsTyping={false}
      onClose={onClose}
      onRemove={() =>
        save({ action: () => removePageRowAction({ id, section: "interests" }), onSaved: onClose })
      }
      onSave={() =>
        save({
          action: () =>
            savePageInterestAction({
              isNew: false,
              row: {
                id,
                line,
                productId: verb === "use" && title.trim() === opened.title ? productId : null,
                title: title.trim(),
                verb,
              },
            }),
          onSaved: onClose,
          typed,
        })
      }
      title={t({
        description: "Over the fields of something somebody likes, on their own page.",
        message: "Edit interest",
      })}
    >
      <VerbPicker onChange={setVerb} value={verb} />
      <LabeledField
        value={title}
        label={t({
          description: "[item-name] What somebody likes.",
          id: "itemName",
          message: "Name",
        })}
      >
        {(field) => (
          <Input
            autoComplete="off"
            {...field}
            maxLength={PAGE_TEXT_LIMITS.interest}
            onChange={(event) => setTitle(event.target.value)}
            value={title}
          />
        )}
      </LabeledField>
      <LabeledField
        value={line}
        label={t({
          description: "The field for who wrote, made or sings something somebody likes.",
          message: "Who it’s by",
        })}
      >
        {(field) => (
          <Input
            autoComplete="off"
            {...field}
            maxLength={PAGE_TEXT_LIMITS.interestLine}
            onChange={(event) => setLine(event.target.value)}
            value={line}
          />
        )}
      </LabeledField>
      <SwitchRow
        isOn={interest.isShown}
        label={t({
          description: "A switch: whether others see this on somebody's page.",
          message: "On your page",
        })}
        onChange={(isShown) =>
          show({ isOnProductPage: isShown && interest.isOnProductPage, isShown })
        }
      />
      {product && interest.isShown && (
        <SwitchRow
          isOn={interest.isOnProductPage}
          label={t({
            description:
              "A switch: whether the page of a product somebody uses names them there. {product} is the product.",
            message: "On {product}’s page",
            values: { product: product.name },
          })}
          onChange={(isOnProductPage) => show({ isOnProductPage, isShown: true })}
        />
      )}
    </EditSheet>
  );
}
