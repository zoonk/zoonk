"use client";

import { type Ai } from "@/lib/billing";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { toBillCents } from "@zoonk/company-prices/team-amounts";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { CircleHelpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useKindNames } from "./kind-names";
import { LimitRow } from "./limit-row";
import { PracticeRows, UseRow } from "./practice-rows";
import { useMoney } from "./use-money";

export function AiLines({ ai, company, isOwner }: { ai: Ai; company: string; isOwner: boolean }) {
  const t = useExtracted();
  const names = useKindNames();
  const money = useMoney(ai.currency);
  const currency = BILL_CURRENCIES.find((code) => code === ai.currency) ?? DEFAULT_CURRENCY;

  return (
    <>
      <ListGroup>
        <PracticeRows canTurnOn={isOwner} company={company} currency={currency} on={ai.on} />
        <UseRow
          canTurnOn={isOwner}
          company={company}
          icon={CircleHelpIcon}
          name={names.help}
          note={t({
            description:
              "Under “Help inside a lesson”. {price} is a very small amount, such as $0.01.",
            message: "Less than {price} each",
            values: { price: money(toBillCents({ currency, usdCents: 1 })) },
          })}
          on={ai.on.help}
          what="help"
        />
      </ListGroup>
      <ListGroup>
        <LimitRow
          canRaise={isOwner}
          company={company}
          currency={ai.currency}
          isFull={ai.isLimitFull}
          limitCents={ai.limitCents}
        />
      </ListGroup>
    </>
  );
}
