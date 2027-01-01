"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { switchUseAction } from "@/lib/billing-actions";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { TEAM_PRICES, toBillCents } from "@zoonk/company-prices/team-amounts";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { showErrorToast } from "@zoonk/ui/components/toast";
import {
  BookOpenIcon,
  CheckIcon,
  CircleHelpIcon,
  type LucideIcon,
  MessageCircleIcon,
  PhoneIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import { ValueRow } from "../settings/value-row";
import { useKindNames } from "./kind-names";
import { useSave } from "./use-action-press";
import { useMoney } from "./use-money";

const CALL_MINUTES = 4;

/** A switch. What it costs is said as somebody turns it on. `on` never waits for the server to move. */
function UseRow({
  canTurnOn,
  company,
  icon: Icon,
  name,
  on,
  price,
  what,
}: {
  /** Turning it on again spends more, which only an owner decides. */
  canTurnOn: boolean;
  company: string;
  icon: LucideIcon;
  name: string;
  on: boolean;
  price: string;
  what: "calls" | "chats" | "help";
}) {
  const t = useExtracted();
  const [shown, setShown] = useOptimistic(on);
  const [isAsking, setIsAsking] = useState(false);
  const [, startTransition] = useTransition();
  const { save } = useSave();

  const turn = (next: boolean) =>
    startTransition(() => {
      setShown(next);
      save(() => switchUseAction({ company, on: next, what }));
    });

  const press = (next: boolean) => {
    if (!next) {
      turn(false);
    } else if (canTurnOn) {
      setIsAsking(true);
    } else {
      showErrorToast(
        t({
          description:
            "Said to somebody who isn't the company's owner and presses a switch that's off: turning it on costs money.",
          message: "Only an owner can turn it on",
        }),
      );
    }
  };

  return (
    <>
      <SwitchSettingRow
        checked={shown}
        label={name}
        leading={<Icon aria-hidden="true" />}
        onCheckedChange={press}
      />
      {isAsking && (
        <ConfirmDialog
          action={t({
            description: "A button. Turns on practice by phone, by chat or help in a lesson.",
            message: "Turn it on",
          })}
          busy={false}
          description={price}
          onClose={() => setIsAsking(false)}
          onConfirm={() => {
            setIsAsking(false);
            turn(true);
          }}
          title={name}
          variant="default"
        />
      )}
    </>
  );
}

/** What each thing our AI does costs, in words. */
function useUsePrices(currency: BillCurrency) {
  const t = useExtracted();
  const about = useEstimatedPrice(useAppLocale(), currency);
  const money = useMoney(currency);
  const { call, chat, lesson } = TEAM_PRICES[currency];

  return {
    call: t({
      description:
        "What practicing by phone costs. {price} already says it's an estimate, such as About $0.45.",
      message: "{price} for {minutes, plural, one {# minute} other {# minutes}}",
      values: { minutes: CALL_MINUTES, price: about(call) },
    }),
    chat: t({
      description:
        "Under what a company pays for by use. {price} already says it's an estimate, such as About $0.03.",
      message: "{price} each",
      values: { price: about(chat) },
    }),
    help: t({
      description: "Under “Help inside a lesson”. {price} is a very small amount, such as $0.01.",
      message: "Less than {price} each",
      values: { price: money(toBillCents({ currency, usdCents: 1 })) },
    }),
    lesson: t({
      description:
        "Under “New content”. {price} already says it's an estimate, such as About $0.60. A lesson is paid for when it's written, and never again.",
      message: "{price} a lesson, once",
      values: { price: about(lesson) },
    }),
  };
}

/** What a company lets our AI do for its people. */
export function UseRows({
  currency,
  on,
  ...row
}: {
  canTurnOn: boolean;
  company: string;
  currency: BillCurrency;
  on: Record<"calls" | "chats" | "help", boolean>;
}) {
  const names = useKindNames();
  const prices = useUsePrices(currency);

  return (
    <>
      <UseRow
        {...row}
        icon={PhoneIcon}
        name={names.call}
        on={on.calls}
        price={prices.call}
        what="calls"
      />
      <UseRow
        {...row}
        icon={MessageCircleIcon}
        name={names.chat}
        on={on.chats}
        price={prices.chat}
        what="chats"
      />
      <UseRow
        {...row}
        icon={CircleHelpIcon}
        name={names.help}
        on={on.help}
        price={prices.help}
        what="help"
      />
    </>
  );
}

/** What a plan adds to its price for each person, before somebody starts it. */
export function PriceRows({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();
  const names = useKindNames();
  const prices = useUsePrices(currency);

  return (
    <>
      <ValueRow icon={CheckIcon} name={t("Lessons already written")}>
        {t({
          description: "Beside “Lessons already written”, where other rows have a price.",
          message: "Free",
        })}
      </ValueRow>
      <ValueRow className="font-sans" icon={BookOpenIcon} name={names.newLesson}>
        {prices.lesson}
      </ValueRow>
      <ValueRow className="font-sans" icon={PhoneIcon} name={names.call}>
        {prices.call}
      </ValueRow>
      <ValueRow className="font-sans" icon={MessageCircleIcon} name={names.chat}>
        {prices.chat}
      </ValueRow>
    </>
  );
}
