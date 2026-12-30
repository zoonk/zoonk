"use client";

import {
  MAX_NAME,
  MAX_OTHER_WAYS,
  type ScreenOf,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { Button } from "@zoonk/ui/components/button";
import { FieldError } from "@zoonk/ui/components/field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { CheckIcon, MinusIcon, PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { newOtherWay } from "./new-screen";
import { type Tell } from "./use-problems";

type Way = ScreenOf<"compare">["ours"];

function WayField({
  icon,
  label,
  maxLength,
  onChange,
  placeholder,
  problem,
  value,
}: {
  icon?: React.ReactNode;
  label: string;
  maxLength: number;
  onChange: (value: string) => void;
  placeholder: string;
  problem?: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      {icon && <span className="h-control flex shrink-0 items-center">{icon}</span>}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Textarea
          aria-invalid={problem ? true : undefined}
          aria-label={label}
          autoComplete="off"
          className="min-h-control"
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          value={value}
        />
        {problem && <FieldError>{problem}</FieldError>}
      </div>
    </div>
  );
}

function WayFields({
  examples,
  field,
  onChange,
  onRemove,
  tell,
  way: { goodFor, name, stopsAt },
}: {
  examples: Way;
  /** Where its problems are told. */
  field: string;
  onChange: (change: Partial<Way>) => void;
  onRemove?: () => void;
  tell: Tell;
  way: Way;
}) {
  const t = useExtracted();

  return (
    <li className="flex flex-col gap-2 border-t py-5 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <WayField
            label={t("A way to do it")}
            maxLength={MAX_NAME}
            onChange={(value) => onChange({ name: value })}
            placeholder={examples.name}
            problem={tell(`${field}.name`)}
            value={name}
          />
        </div>
        {onRemove && (
          <Button
            aria-label={t("Take this one out")}
            edge="end"
            onClick={onRemove}
            size="icon"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <WayField
        icon={<CheckIcon aria-hidden="true" className="text-success size-4" />}
        label={t("What it’s good for")}
        maxLength={PAGE_LESSON_LIMITS.optionWords}
        onChange={(value) => onChange({ goodFor: value })}
        placeholder={examples.goodFor}
        problem={tell(`${field}.goodFor`)}
        value={goodFor}
      />
      <WayField
        icon={<MinusIcon aria-hidden="true" className="text-muted-foreground size-4" />}
        label={t("Where it stops")}
        maxLength={PAGE_LESSON_LIMITS.optionWords}
        onChange={(value) => onChange({ stopsAt: value })}
        placeholder={examples.stopsAt}
        problem={tell(`${field}.stopsAt`)}
        value={stopsAt}
      />
    </li>
  );
}

/** Each way people do it, the company's last, laid out as visitors read them. */
export function CompareScreen({
  onChange,
  screen: { others, ours },
  tell,
}: {
  onChange: (change: Partial<Pick<ScreenOf<"compare">, "others" | "ours">>) => void;
  screen: ScreenOf<"compare">;
  tell: Tell;
}) {
  const t = useExtracted();

  const theirExamples = {
    goodFor: t({
      description:
        "In a comparison of ways to get invoices paid, the example of what a spreadsheet is good for.",
      message: "Free, and you know it already",
    }),
    name: t({
      description:
        "In a comparison of ways to get invoices paid, the example of another way to do it.",
      message: "A spreadsheet",
    }),
    stopsAt: t({
      description:
        "In a comparison of ways to get invoices paid, the example of where a spreadsheet stops helping.",
      message: "It never reminds anyone",
    }),
  };

  const ourExamples = {
    goodFor: t({
      description:
        "In a comparison of ways to get invoices paid, the example of what the company's product is good for.",
      message: "Reminds them for you",
    }),
    name: t({
      description:
        "In a comparison of ways to get invoices paid, the example of the company's own product.",
      message: "Your product",
    }),
    stopsAt: t({
      description:
        "In a comparison of ways to get invoices paid, the example of an honest limit of the company's own product.",
      message: "It can’t make them pay",
    }),
  };

  return (
    <div className="flex flex-col gap-4">
      <ul>
        {others.map(({ id, ...way }) => (
          <WayFields
            examples={theirExamples}
            field={`others.${id}`}
            key={id}
            onChange={(change) =>
              onChange({
                others: others.map((other) => (other.id === id ? { ...other, ...change } : other)),
              })
            }
            onRemove={
              others.length > 1
                ? () => onChange({ others: others.filter((other) => other.id !== id) })
                : undefined
            }
            tell={tell}
            way={way}
          />
        ))}
        <WayFields
          examples={ourExamples}
          field="ours"
          onChange={(change) => onChange({ ours: { ...ours, ...change } })}
          tell={tell}
          way={ours}
        />
      </ul>
      {others.length < MAX_OTHER_WAYS && (
        <Button
          className="self-start"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => onChange({ others: [...others, newOtherWay()] })}
          variant="ghost"
        >
          {t("Add another way")}
        </Button>
      )}
    </div>
  );
}
