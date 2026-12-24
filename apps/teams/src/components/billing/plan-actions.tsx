"use client";

import { type Bill } from "@/lib/billing";
import { changePlanAction, openCardPageAction } from "@/lib/billing-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { CircleXIcon, CreditCardIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useOpenPage, useSave } from "./use-action-press";

type CardPlan = Extract<Bill["plan"], { kind: "card" }>;

function CancelPlan({ company, endsAt }: { company: string; endsAt: Date }) {
  const t = useExtracted();
  const day = useFormatMomentDate();
  const [open, setOpen] = useState(false);
  const { pending, save } = useSave();

  return (
    <>
      <ListRowButton onClick={() => setOpen(true)}>
        <ListRowIcon>
          <CircleXIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Cancel the plan")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      <AlertDialog onOpenChange={setOpen} open={open}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Cancel the plan?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t({
                description:
                  "Before a company's owner cancels. {day} is a day, such as January 31, 2027.",
                message:
                  "Everything works until {day}. After that, nothing new starts, and you keep every course and certificate.",
                values: { day: day(endsAt) },
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Keep it")}</AlertDialogCancel>
            <AlertDialogAction
              busy={pending}
              onClick={() =>
                save(
                  () => changePlanAction({ change: "canceled", company }),
                  () => setOpen(false),
                )
              }
            >
              {t("Cancel the plan")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** The card and the end of the plan. A company with a contract has neither. */
export function PlanActions({
  company,
  monthEndsAt,
  plan,
}: {
  company: string;
  monthEndsAt: Date;
  plan: CardPlan;
}) {
  const t = useExtracted();
  const card = useOpenPage(() => openCardPageAction(company));
  const { pending, save } = useSave();

  return (
    <ListGroup>
      <ListRowButton aria-busy={card.pending || undefined} onClick={card.press}>
        <ListRowIcon>
          <CreditCardIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Card and billing details")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      {plan.endsAt ? (
        <ListRowButton
          aria-busy={pending || undefined}
          chevron={false}
          onClick={() => save(() => changePlanAction({ change: "resumed", company }))}
        >
          <ListRowIcon>
            <RotateCcwIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Keep the plan")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      ) : (
        <CancelPlan company={company} endsAt={monthEndsAt} />
      )}
    </ListGroup>
  );
}
