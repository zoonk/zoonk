"use client";

import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine, ItemSupport } from "@zoonk/learn/questions/item-text";
import { Button } from "@zoonk/ui/components/button";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { useChoiceText } from "./test-choices";
import { useTestReasons } from "./use-test-reasons";

const NONE = "none";

type Send = Promise<{ data?: unknown; reason?: string; status: string }>;

/** Which answer is right, for a question whose key was wrong. Null when none of them is. */
export function KeySheet({
  action,
  isNews = false,
  onClose,
  onKeep,
  question: { choices, found = null, language, support, text },
  send,
}: {
  action: string;
  /** What goes to somebody else, who already knows what the key says. */
  isNews?: boolean;
  onClose: () => void;
  /** Leaves the key as it is, where somebody said it's wrong. */
  onKeep?: () => Send;
  question: Pick<TestPage["questions"][number], "language" | "support" | "text"> & {
    choices: readonly { isRight: boolean; text: string | null }[];
    /** The one we found is right, with whose test it changes. */
    found?: TestPage["questions"][number]["found"];
  };
  send: (asked: { right: number | null; why?: string }) => Send;
}) {
  const t = useExtracted();
  const choiceText = useChoiceText();
  const list = new Intl.ListFormat(useAppLocale(), { type: "conjunction" });
  const { change, pending } = useChange(useTestReasons());

  const [right, setRight] = useState<string | null>(() => {
    if (found) {
      return found.right === null ? NONE : String(found.right);
    }

    return choices.length === 0 ? NONE : null;
  });

  return (
    <FormSheet
      action={action}
      busy={pending}
      beside={
        onKeep && (
          <Button
            disabled={pending}
            onClick={() => change(onKeep, { onDone: onClose })}
            size="lg"
            type="button"
            variant="outline"
          >
            {t({
              description:
                "[button] A teacher said a question's answer key is wrong. Whoever made the test looked, and it's right.",
              message: "The key is right",
            })}
          </Button>
        )
      }
      canSave={right !== null && !(isNews && choices[Number(right)]?.isRight)}
      onClose={onClose}
      onSubmit={() =>
        change(
          (why) => send({ right: right === null || right === NONE ? null : Number(right), why }),
          { onDone: onClose },
        )
      }
      title={t("Which one is right?")}
    >
      <div className="flex flex-col gap-3" lang={language}>
        <ItemSupport {...support} locale={language} />
        <p className="text-base leading-snug font-medium">
          <ItemLine locale={language} text={text} />
        </p>
      </div>
      <RadioGroup className="pb-4" onValueChange={(value) => setRight(String(value))} value={right}>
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
      {found && found.moves.length > 0 && (
        <p className="text-sm">
          {t("{count, plural, one {# test goes up} other {# tests go up}}: {names}", {
            count: found.moves.length,
            names: list.format(found.moves),
          })}
        </p>
      )}
    </FormSheet>
  );
}
