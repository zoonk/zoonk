"use client";

import { requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { MONTHLY_LIMIT_CENTS } from "@zoonk/core/brands/billing/limit-contract";
import { Button } from "@zoonk/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Switch } from "@zoonk/ui/components/switch";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useRef, useState } from "react";
import { useProtectedAction } from "../use-protected-action";
import { usePrice } from "./use-price";

const CENTS = 100;
const DOLLAR = "$";

/**
 * Off until the company wants one. The whole bill counts toward it, the page included, so a typed
 * amount shows what it leaves for lessons, and one below the page's own price is never sent.
 */
export function LimitSetting({
  isReached = false,
  limitCents,
}: {
  /** Raising it is what the page is for now, so its button shows before anything changed. */
  isReached?: boolean;
  limitCents: number | null;
}) {
  const t = useExtracted();
  const input = useRef<HTMLInputElement>(null);
  const labelId = useId();
  const meaningId = useId();
  const price = usePrice();
  const saved = limitCents === null ? "" : String(limitCents / CENTS);
  const [on, setOn] = useState(limitCents !== null);
  const [amount, setAmount] = useState(saved);
  const [isRefused, setIsRefused] = useState(false);
  const { ask, pending } = useProtectedAction();

  const cents = Math.round(Number(amount) * CENTS);
  const next = on ? cents : null;
  const changed = on ? cents > 0 && next !== limitCents : limitCents !== null;
  const { min } = MONTHLY_LIMIT_CENTS;
  const isTooLow = on && cents < min;

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();

        if (changed && !isTooLow) {
          ask(() =>
            requestProtectedAction({ input: { limitCents: next }, kind: "setMonthlyLimit" }),
          );
        } else {
          setIsRefused(isTooLow);
          input.current?.select();
        }
      }}
    >
      <div className="flex min-h-11 items-center justify-between gap-4">
        <span className="text-sm font-medium" id={labelId}>
          {t("Monthly limit")}
        </span>
        <span className="flex items-center gap-4">
          {on && (
            <InputGroup className="w-32">
              <InputGroupAddon>{DOLLAR}</InputGroupAddon>
              <InputGroupInput
                aria-describedby={meaningId}
                aria-invalid={isRefused}
                aria-label={t("Monthly limit in US dollars")}
                inputMode="decimal"
                min={min / CENTS}
                onChange={(event) => {
                  setAmount(event.target.value);
                  setIsRefused(false);
                }}
                ref={input}
                step="any"
                type="number"
                value={amount}
              />
            </InputGroup>
          )}
          <Switch aria-labelledby={labelId} checked={on} onCheckedChange={setOn} />
        </span>
      </div>
      {(changed || isReached) && (
        <div className="flex items-center justify-between gap-4">
          <span
            className={cn(
              "text-sm tabular-nums",
              isRefused ? "text-destructive" : "text-muted-foreground",
            )}
            id={meaningId}
            role="status"
          >
            {on &&
              changed &&
              (isTooLow
                ? t("Your page alone is {price}", { price: price(min) })
                : t("Leaves {price} for lessons", { price: price(cents - min) }))}
          </span>
          <Button busy={pending} type="submit" variant={isReached ? "default" : "outline"}>
            {isReached && on ? t("Raise limit") : t("Save limit")}
          </Button>
        </div>
      )}
    </form>
  );
}
