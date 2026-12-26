"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { CircleHelpIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** In the account's menu, where a message goes to our team. */
export function HelpMenuItem() {
  const t = useExtracted();

  return (
    <DropdownMenuItem render={<LearnLink href="/help" />}>
      <CircleHelpIcon aria-hidden="true" />
      {t({ description: "[support] The help area for contacting Zoonk.", message: "Help" })}
    </DropdownMenuItem>
  );
}
