"use client";

import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { CheckedOrder } from "../../_components/checked-order";
import { focusQuestionMainAction } from "../../_components/question-actions";
import { SlideIntoPlace } from "../../_components/slide-into-place";
import { SortableList } from "../../_components/sortable-list";
import { ItemLine } from "../../questions/item-text";

export type OrderResult = { correctOrder: readonly number[]; order: readonly number[] | null };

export function OrderQuestion({
  disabled,
  onChange,
  order,
  result,
  steps,
}: {
  disabled: boolean;
  onChange: (answer: { order: number[] }) => void;
  order?: readonly number[];
  result: OrderResult | null;
  steps: readonly string[];
}) {
  const t = useExtracted();

  const displayed = result?.order ?? order ?? steps.map((_, index) => index);
  const expected = result?.correctOrder ?? [];
  const revealed = expected.length > 0;
  const placed = revealed ? (result?.order ?? []) : displayed;

  function stepFace(id: string) {
    return (
      <span className="text-reading min-w-0 flex-1 py-1 font-medium wrap-break-word">
        <ItemLine text={steps[Number(id)] ?? ""} />
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <SlideIntoPlace arrangement={revealed}>
        {result || disabled ? (
          <CheckedOrder expected={expected.map(String)} order={placed.map(String)}>
            {stepFace}
          </CheckedOrder>
        ) : (
          <SortableList
            items={displayed.map((index) => ({ id: String(index), label: steps[index] ?? "" }))}
            label={t("Steps, in your order")}
            onReorder={(ids) => onChange({ order: ids.map(Number) })}
            renderItem={(item) => stepFace(item.id)}
          />
        )}
      </SlideIntoPlace>
      {!result && !disabled && steps.length === 2 && !order && (
        <Button
          className="self-start"
          onClick={() => {
            onChange({ order: [...displayed] });
            focusQuestionMainAction();
          }}
          type="button"
          variant="outline"
        >
          {t("Keep this order")}
        </Button>
      )}
    </div>
  );
}
