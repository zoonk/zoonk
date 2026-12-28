"use client";

import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { BeltLevel } from "@zoonk/learn/shell/level-link";
import { DropdownMenu, DropdownMenuTrigger } from "@zoonk/ui/components/dropdown-menu";
import { SIDEBAR_ACCOUNT_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { useExtracted } from "next-intl";
import { LearnerAvatar } from "../components/account/user-avatar";
import { UserDropdownMenu } from "../components/account/user-dropdown-menu";
import { useLearnerSite } from "../components/learn/learner-site";
import { useBeltLabel } from "../lib/belt-label";

/** Named by its visible words first, so voice control users press it by the name they see. */
function AccountTrigger({
  children,
  name,
  said,
}: {
  children?: React.ReactNode;
  name: string;
  said: string[];
}) {
  return (
    <SidebarTooltip label={name}>
      <DropdownMenuTrigger className={SIDEBAR_ACCOUNT_CLASS}>
        <span aria-hidden="true" className="flex size-6 shrink-0 overflow-hidden rounded-full">
          <LearnerAvatar />
        </span>
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="sr-only">{`, ${said.join(", ")}`}</span>
        {children}
      </DropdownMenuTrigger>
    </SidebarTooltip>
  );
}

function AccountTriggerWithLevel({
  level,
  name,
}: {
  level: NonNullable<LearnerSummary["level"]>;
  name: string;
}) {
  const t = useExtracted();
  const belt = useBeltLabel(level.color);
  const levelNumber = String(level.level);

  const said = [t("{belt}, level {level}", { belt, level: levelNumber }), t("User menu")];

  return (
    <AccountTrigger name={name} said={said}>
      <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs font-normal tabular-nums">
        <BeltLevel color={level.color} level={t("Level {level}", { level: levelNumber })} />
      </span>
    </AccountTrigger>
  );
}

function AccountTriggerWithoutLevel({ name }: { name: string }) {
  const t = useExtracted();
  return <AccountTrigger name={name} said={[t("User menu")]} />;
}

export function LearnerAccountRow({ summary }: { summary: LearnerSummary }) {
  const t = useExtracted();
  const { account, identity, level } = summary;
  const name = identity.isAnonymous ? t("Guest") : account.name || account.email;
  const { places } = useLearnerSite();

  return (
    <DropdownMenu>
      {level && places.level ? (
        <AccountTriggerWithLevel level={level} name={name} />
      ) : (
        <AccountTriggerWithoutLevel name={name} />
      )}

      <UserDropdownMenu align="start" includeFeedback={false} side="top" />
    </DropdownMenu>
  );
}
