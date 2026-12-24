"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { SendFeedbackItem } from "@zoonk/learn/feedback/report-problem-item";
import { LearnLink } from "@zoonk/learn/learn-link";
import {
  PlaceBarAccount,
  PlaceBarAccountSkeleton,
  PlaceSideAccount,
  PlaceSideAccountSkeleton,
} from "@zoonk/learn/shell/place-account";
import { logout } from "@zoonk/learner-web/lib/logout";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { EyeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense } from "react";
import { useCompany } from "./company-context";

/** They go by the name they have at this company; the address and the photo are their account's, for them alone. */
function useMe() {
  const open = useCompany();
  return open && { ...open.account, name: open.current.personName };
}

function WhatTheySeeItem() {
  const t = useExtracted();
  const open = useCompany();

  return (
    open && (
      <DropdownMenuItem
        render={<LearnLink href={getCompanyPath(open.current.address, "/what-they-see")} />}
      >
        <EyeIcon aria-hidden="true" />
        {t("What {company} sees", { company: open.current.name })}
      </DropdownMenuItem>
    )
  );
}

/** A person of ours answers by email. The message goes with the page it was written on, which names the company. */
function TalkToUsItem() {
  const t = useExtracted();

  return (
    <SendFeedbackItem
      label={t({
        description: "A link that opens an email to us, for a company with a question.",
        message: "Talk to us",
      })}
      screen="teams-account-menu"
    />
  );
}

function SideAccount() {
  const me = useMe();

  return (
    me && (
      <PlaceSideAccount onLogout={() => void logout()} person={me}>
        <WhatTheySeeItem />
        <TalkToUsItem />
      </PlaceSideAccount>
    )
  );
}

export function CompanySideAccount() {
  return (
    <Suspense fallback={<PlaceSideAccountSkeleton />}>
      <SideAccount />
    </Suspense>
  );
}

function BarAccount() {
  const me = useMe();

  return (
    me && (
      <PlaceBarAccount onLogout={() => void logout()} person={me}>
        <WhatTheySeeItem />
        <TalkToUsItem />
      </PlaceBarAccount>
    )
  );
}

export function CompanyBarAccount() {
  return (
    <Suspense fallback={<PlaceBarAccountSkeleton />}>
      <BarAccount />
    </Suspense>
  );
}
