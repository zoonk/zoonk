"use client";

import { fixKeyAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { useChoiceText } from "./test-choices";
import { useTestReasons } from "./use-test-reasons";

const NONE = "none";

/** A key that was wrong: which answer is right, and everyone gets the point, whoever's sheet is read later too. */
export function FixKeySheet({
  assignmentId,
  onClose,
  question: { choices, id: questionId, language, text },
}: {
  assignmentId: string;
  onClose: () => void;
  question: TestPage["questions"][number];
}) {
  const t = useExtracted();
  const choiceText = useChoiceText();
  const { change, pending } = useChange(useTestReasons());
  const [right, setRight] = useState<string | null>(choices.length === 0 ? NONE : null);

  return (
    <FormSheet
      action={t("Give everyone the point")}
      busy={pending}
      canSave={right !== null}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            fixKeyAction({
              assignmentId,
              questionId,
              right: right === null || right === NONE ? null : Number(right),
            }),
          { onDone: onClose },
        )
      }
      title={t("Which one is right?")}
    >
      <p className="text-base leading-snug" lang={language}>
        <ItemLine locale={language} text={text} />
      </p>
      <RadioGroup onValueChange={(value) => setRight(String(value))} value={right}>
        {choices.map((choice, place) => (
          <RadioGroupOption key={choiceText({ place, text: choice.text })}>
            <RadioGroupItem value={String(place)} />
            <span className="font-normal" lang={language}>
              <ItemLine locale={language} text={choiceText({ place, text: choice.text })} />
            </span>
          </RadioGroupOption>
        ))}
        <RadioGroupOption>
          <RadioGroupItem value={NONE} />
          <span className="font-normal">{t("None of them")}</span>
        </RadioGroupOption>
      </RadioGroup>
    </FormSheet>
  );
}
