"use client";

import { TOWN_AGREEMENT_PATH, getInviteLeadersPath } from "@/lib/town-paths";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { MailPlusIcon, SignatureIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Who runs each school, and who signed for the town. */
export function SchoolsMenu() {
  const t = useExtracted();

  return (
    <TaskHeaderMenu>
      <DropdownMenuItem render={<LearnLink href={getInviteLeadersPath()} />}>
        <MailPlusIcon aria-hidden="true" />
        {t("Who runs each school?")}
      </DropdownMenuItem>
      <DropdownMenuItem render={<LearnLink href={TOWN_AGREEMENT_PATH} />}>
        <SignatureIcon aria-hidden="true" />
        {t({
          description: "Opens the agreement somebody signed for a town.",
          message: "The town’s agreement",
        })}
      </DropdownMenuItem>
    </TaskHeaderMenu>
  );
}
