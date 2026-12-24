"use client";

import { StartPaying } from "@/components/billing/start-paying";
import { type Offer } from "@/lib/billing";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { DoorOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Whoever is on the list and can't come in before the company pays. Its press says what that costs. */
export function PlanWaitsRow({ company, offer }: { company: string; offer: Offer }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  if (offer.waiting === 0) {
    return null;
  }

  return (
    <>
      <ListGroup variant="panel">
        <ListRowButton onClick={() => setOpen(true)}>
          <ListRowIcon>
            <DoorOpenIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t(
                "{count, plural, one {# person gets in once your plan starts} other {# people get in once your plan starts}}",
                { count: offer.waiting },
              )}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
      <StartPaying
        company={company}
        offer={offer}
        onOpenChange={setOpen}
        open={open}
        people={offer.people + offer.waiting}
      />
    </>
  );
}
