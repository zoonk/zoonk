"use client";

import { setLimitAction } from "@/lib/billing-actions";
import { parseWrittenNumber } from "@zoonk/core/library/sources/written-numbers";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { cn } from "@zoonk/ui/lib/utils";
import { GaugeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useSave } from "./use-action-press";
import { useMoney } from "./use-money";

const CENTS = 100;

type Limit = {
  /** Raising it or taking it away spends more, which only an owner decides. */
  canRaise: boolean;
  company: string;
  currency: string;
  limitCents: number | null;
};

function LimitForm({
  canRaise,
  company,
  currency,
  limitCents,
  onDone,
}: Limit & { onDone: () => void }) {
  const t = useExtracted();
  const money = useMoney(currency);
  const formId = useId();
  const noteId = useId();
  const [amount, setAmount] = useState(limitCents === null ? "" : String(limitCents / CENTS));
  const { pending, save } = useSave();

  const cents = Math.round((parseWrittenNumber(amount.replaceAll(/\s/gu, "")) ?? 0) * CENTS);
  const isAmount = Number.isSafeInteger(cents) && cents > 0;
  const isTooHigh = !canRaise && limitCents !== null && cents > limitCents;
  const symbol = money(0).replaceAll(/[\d.,\s]/gu, "");

  return (
    <>
      <DrawerContent className="flex flex-col gap-4 pt-2">
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();

            if (isAmount && !isTooHigh) {
              save(() => setLimitAction({ company, limitCents: cents }), onDone);
            }
          }}
        >
          <InputGroup>
            <InputGroupAddon>{symbol}</InputGroupAddon>
            <InputGroupInput
              aria-describedby={noteId}
              aria-label={t("Monthly limit")}
              autoComplete="off"
              inputMode="decimal"
              onChange={(event) => setAmount(event.target.value)}
              value={amount}
            />
          </InputGroup>
        </form>
        <p className="text-muted-foreground text-sm" id={noteId}>
          {isTooHigh
            ? t("Only an owner can raise it.")
            : t({
                description:
                  "Under the field where a company sets the most its AI may cost in a month. What has a date, or what somebody already started, is billed above it.",
                message:
                  "At the limit, new lessons, new practice and help in lessons wait for next month. What has a date or already started goes on, and is added to your bill.",
              })}
        </p>
      </DrawerContent>
      <DrawerFooter>
        {limitCents !== null && canRaise && (
          <Button
            busy={pending}
            onClick={() => save(() => setLimitAction({ company, limitCents: null }), onDone)}
            size="lg"
            variant="outline"
          >
            {t("No limit")}
          </Button>
        )}
        <EnterButton
          busy={pending}
          disabled={!isAmount || isTooHigh}
          form={formId}
          size="lg"
          type="submit"
        >
          {t("Set limit")}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

/** It says what still goes above the limit before anybody sets one. */
export function LimitRow({ isFull = false, ...limit }: Limit & { isFull?: boolean }) {
  const t = useExtracted();
  const money = useMoney(limit.currency);
  const [open, setOpen] = useState(false);

  const shown =
    limit.limitCents === null
      ? t({ description: "Beside “Monthly limit”: the company set none.", message: "None" })
      : money(limit.limitCents);

  return (
    <>
      <ListRowButton onClick={() => setOpen(true)}>
        <ListRowIcon>
          <GaugeIcon className={cn(isFull && "text-warning")} />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Monthly limit")}</ListRowTitle>
          {isFull && (
            <ListRowDescription>
              {t({
                description:
                  "Under “Monthly limit”, once a company's AI cost as much this month as it lets it cost.",
                message: "Full. New lessons and practice wait for next month.",
              })}
            </ListRowDescription>
          )}
        </ListRowContent>
        <ListRowTrailing className={limit.limitCents === null ? "font-sans" : undefined}>
          {shown}
        </ListRowTrailing>
      </ListRowButton>
      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup>
          <DrawerHeader closeLabel={t("Close")}>
            <DrawerTitle>{t("Monthly limit on AI")}</DrawerTitle>
          </DrawerHeader>
          <LimitForm {...limit} onDone={() => setOpen(false)} />
        </DrawerPopup>
      </Drawer>
    </>
  );
}
