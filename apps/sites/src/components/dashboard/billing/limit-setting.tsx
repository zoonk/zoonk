"use client";

import { requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { Button } from "@zoonk/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Switch } from "@zoonk/ui/components/switch";
import { useExtracted } from "next-intl";
import { useId, useRef, useState } from "react";
import { useProtectedAction } from "../use-protected-action";

const CENTS = 100;
const DOLLAR = "$";

/** Off until the company wants one. Any amount works, and the whole bill counts toward it. */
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
  const saved = limitCents === null ? "" : String(limitCents / CENTS);
  const [on, setOn] = useState(limitCents !== null);
  const [amount, setAmount] = useState(saved);
  const { ask, pending } = useProtectedAction();

  const cents = Math.round(Number(amount) * CENTS);
  const next = on ? cents : null;
  const changed = on ? cents > 0 && next !== limitCents : limitCents !== null;

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();

        if (changed) {
          ask(() =>
            requestProtectedAction({ input: { limitCents: next }, kind: "setMonthlyLimit" }),
          );
        } else {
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
                aria-label={t("Monthly limit in US dollars")}
                inputMode="decimal"
                min="1"
                onChange={(event) => setAmount(event.target.value)}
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
        <Button
          busy={pending}
          className="self-end"
          type="submit"
          variant={isReached ? "default" : "outline"}
        >
          {isReached && on ? t("Raise limit") : t("Save limit")}
        </Button>
      )}
    </form>
  );
}
