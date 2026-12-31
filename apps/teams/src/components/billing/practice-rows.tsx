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
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Switch } from "@zoonk/ui/components/switch";
import { BookOpenIcon, type LucideIcon, MessageCircleIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { useKindNames } from "./kind-names";
import { useSave } from "./use-action-press";

const CALL_MINUTES = 4;

/** `on` never waits for the server to move. */
export function UseRow({
  canTurnOn,
  company,
  icon: Icon,
  name,
  note,
  on,
  what,
}: {
  /** Turning it on again spends more, which only an owner decides. */
  canTurnOn: boolean;
  company: string;
  icon: LucideIcon;
  name: string;
  note: string;
  on: boolean;
  what: "calls" | "chats" | "help";
}) {
  const t = useExtracted();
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
        <ListRowDescription>
          {shown || canTurnOn
            ? note
            : t({
                description:
                  "Under a switch that's off, for somebody who isn't the company's owner: turning it on costs money.",
                message: "Only an owner can turn it on",
              })}
        </ListRowDescription>
      </ListRowContent>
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

export function NewContentRow({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();
  const names = useKindNames();
  const about = useEstimatedPrice(useAppLocale(), currency);

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <BookOpenIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{names.newLesson}</ListRowTitle>
        <ListRowDescription>
          {t({
            description:
              "Under “New content”. {price} already says it's an estimate, such as About $0.60. A lesson is paid for when it's written, and never again.",
            message: "{price} a lesson, once",
            values: { price: about(TEAM_PRICES[currency].lesson) },
          })}
        </ListRowDescription>
      </ListRowContent>
    </ListRow>
  );
}

export function PracticeRows({
  currency,
  on,
  ...row
}: {
  canTurnOn: boolean;
  company: string;
  currency: BillCurrency;
  on: { calls: boolean; chats: boolean };
}) {
  const t = useExtracted();
  const names = useKindNames();
  const locale = useAppLocale();
  const about = useEstimatedPrice(locale, currency);
  const { call, chat } = TEAM_PRICES[currency];

  return (
    <>
      <UseRow
        {...row}
        icon={PhoneIcon}
        name={names.call}
        note={t({
          description:
            "Under “Practice by phone”. {price} already says it's an estimate, such as About $0.45.",
          message: "{price} for {minutes, plural, one {# minute} other {# minutes}}",
          values: { minutes: CALL_MINUTES, price: about(call) },
        })}
        on={on.calls}
        what="calls"
      />
      <UseRow
        {...row}
        icon={MessageCircleIcon}
        name={names.chat}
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
