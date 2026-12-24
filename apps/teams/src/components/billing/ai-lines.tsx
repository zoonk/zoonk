"use client";

import { type Ai } from "@/lib/billing";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { CircleHelpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LimitRow } from "./limit-row";
import { NewLessonsRow, PracticeRows, UseRow } from "./practice-rows";
import { useMoney } from "./use-money";

/** Each use of AI: about what one costs, what they all cost this month, and its switch. */
export function AiLines({ ai, company, isOwner }: { ai: Ai; company: string; isOwner: boolean }) {
  const t = useExtracted();
  const money = useMoney(ai.currency);
  const currency = BILL_CURRENCIES.find((code) => code === ai.currency) ?? DEFAULT_CURRENCY;
  const amount = (cents = 0) => (ai.kinds ? money(cents) : undefined);

  return (
    <ListGroup>
      <NewLessonsRow amount={amount(ai.kinds?.newLesson)} currency={currency} />
      <PracticeRows
        amounts={ai.kinds && { call: money(ai.kinds.call ?? 0), chat: money(ai.kinds.chat ?? 0) }}
        canTurnOn={isOwner}
        company={company}
        currency={currency}
        on={ai.on}
      />
      <UseRow
        amount={amount(ai.kinds?.help)}
        canTurnOn={isOwner}
        company={company}
        icon={CircleHelpIcon}
        name={t("Help inside a lesson")}
        note={t({
          description: "Under “Help inside a lesson”. {price} is the smallest amount of money.",
          message: "Less than {price} each",
          values: { price: money(1) },
        })}
        on={ai.on.help}
        what="help"
      />
      <LimitRow
        canRaise={isOwner}
        company={company}
        currency={ai.currency}
        isFull={ai.isLimitFull}
        limitCents={ai.limitCents}
      />
    </ListGroup>
  );
}
