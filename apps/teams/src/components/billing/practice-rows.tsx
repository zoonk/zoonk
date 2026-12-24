"use client";

import { switchUseAction } from "@/lib/billing-actions";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Switch } from "@zoonk/ui/components/switch";
import { BookOpenIcon, type LucideIcon, MessageCircleIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { useSave } from "./use-action-press";

const CALL_MINUTES = 4;

/** One use of AI with its price and its switch. `on` never waits for the server to move. */
export function UseRow({
  amount,
  canTurnOn,
  company,
  icon: Icon,
  name,
  note,
  on,
  what,
}: {
  amount?: string;
  /** Turning it on again spends more, which only an owner decides. */
  canTurnOn: boolean;
  company: string;
  icon: LucideIcon;
  name: string;
  note: string;
  on: boolean;
  what: "calls" | "chats" | "help";
}) {
  const [shown, setShown] = useOptimistic(on);
  const [, startTransition] = useTransition();
  const { save } = useSave();

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        <ListRowDescription>{note}</ListRowDescription>
      </ListRowContent>
      {amount && <ListRowTrailing>{amount}</ListRowTrailing>}
      <Switch
        aria-label={name}
        checked={shown}
        disabled={!shown && !canTurnOn}
        onCheckedChange={(next) =>
          startTransition(() => {
            setShown(next);
            save(() => switchUseAction({ company, on: next, what }));
          })
        }
      />
    </ListRow>
  );
}

/** A new lesson with about what it costs. */
export function NewLessonsRow({ amount, currency }: { amount?: string; currency: BillCurrency }) {
  const t = useExtracted();
  const about = useEstimatedPrice(useAppLocale(), currency);

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <BookOpenIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{t("New lessons")}</ListRowTitle>
        <ListRowDescription>
          {t({
            description:
              "Under “New lessons”. {price} already says it's an estimate, such as About $0.60. A lesson is paid for when it's written, and never again.",
            message: "{price} each, once",
            values: { price: about(TEAM_PRICES[currency].lesson) },
          })}
        </ListRowDescription>
      </ListRowContent>
      {amount && <ListRowTrailing>{amount}</ListRowTrailing>}
    </ListRow>
  );
}

/** Practice by phone and by chat, each with about what it costs. */
export function PracticeRows({
  amounts,
  currency,
  on,
  ...row
}: {
  amounts?: { call: string; chat: string } | null;
  canTurnOn: boolean;
  company: string;
  currency: BillCurrency;
  on: { calls: boolean; chats: boolean };
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const about = useEstimatedPrice(locale, currency);
  const { call, chat } = TEAM_PRICES[currency];

  return (
    <>
      <UseRow
        {...row}
        amount={amounts?.call}
        icon={PhoneIcon}
        name={t("Practice calls")}
        note={t({
          description:
            "Under “Practice calls”. {price} already says it's an estimate, such as About $0.45.",
          message: "{price} for {minutes, plural, one {# minute} other {# minutes}}",
          values: { minutes: CALL_MINUTES, price: about(call) },
        })}
        on={on.calls}
        what="calls"
      />
      <UseRow
        {...row}
        amount={amounts?.chat}
        icon={MessageCircleIcon}
        name={t("Practice chats")}
        note={t({
          description:
            "Under what a company pays for by use. {price} already says it's an estimate, such as About $0.03.",
          message: "{price} each",
          values: { price: about(chat) },
        })}
        on={on.chats}
        what="chats"
      />
    </>
  );
}
