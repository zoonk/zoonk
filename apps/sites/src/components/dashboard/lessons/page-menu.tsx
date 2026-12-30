"use client";

import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ArrowUpDownIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeMenu } from "../courses/change-menu";

/** What few people need of their lessons: their order and topics, and courses for the team alone. */
export function PageMenu() {
  const t = useExtracted();
  const router = useRouter();

  return (
    <ChangeMenu label={t("More for your lessons")}>
      <DropdownMenuItem onClick={() => router.push("/dashboard/lessons/arrange")}>
        <ArrowUpDownIcon aria-hidden="true" />
        {t("Order and topics")}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => router.push("/dashboard/courses/new")}>
        <LockIcon aria-hidden="true" />
        {t("New course for your team")}
      </DropdownMenuItem>
    </ChangeMenu>
  );
}
