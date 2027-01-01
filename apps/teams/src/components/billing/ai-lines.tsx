"use client";

import { type Ai } from "@/lib/billing";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { LimitRow } from "./limit-row";
import { UseRows } from "./practice-rows";

export function AiLines({ ai, company, isOwner }: { ai: Ai; company: string; isOwner: boolean }) {
  const currency = BILL_CURRENCIES.find((code) => code === ai.currency) ?? DEFAULT_CURRENCY;

  return (
    <>
      <ListGroup>
        <UseRows canTurnOn={isOwner} company={company} currency={currency} on={ai.on} />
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
