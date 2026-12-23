"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageTitle } from "@zoonk/learn/_components/page";
import { DoneMark, StatusMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { PlanFrame } from "./brand-frame";

function PlanRow({ children, state }: { children: ReactNode; state: "current" | "done" | "todo" }) {
  return (
    <ListRow aria-current={state === "current" ? "step" : undefined}>
      <ListRowLeading>
        {state === "done" ? (
          <DoneMark className="size-4" />
        ) : (
          <StatusMark status={state === "current" ? "next" : "todo"} />
        )}
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className={cn(state === "done" && "text-muted-foreground")}>
          {children}
        </ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}

export function JobPlan() {
  const t = useExtracted("brandDemo");

  return (
    <PlanFrame>
      <PageTitle>{t("Plan")}</PageTitle>
      <ListGroup>
        <PlanRow state="done">{t("How app subscriptions work")}</PlanRow>
        <PlanRow state="current">{t("What your product does")}</PlanRow>
        <PlanRow state="todo">{t("Find out why a purchase failed")}</PlanRow>
        <PlanRow state="todo">{t("Answer an upset developer")}</PlanRow>
        <PlanRow state="todo">{t("Practice interview")}</PlanRow>
        <ListRow>
          <ListRowIcon>
            <FlagIcon aria-hidden="true" className="text-foreground" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Developer Support Engineer")}</ListRowTitle>
          </ListRowContent>
        </ListRow>
      </ListGroup>
    </PlanFrame>
  );
}
