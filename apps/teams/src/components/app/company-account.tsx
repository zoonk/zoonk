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
import { EyeIcon, LanguagesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AfterPage, useCompany } from "./company-context";
import { LanguageSheet } from "./my-language";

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
        {t("Who sees what")}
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

function Account({ menu: Menu }: { menu: typeof PlaceBarAccount }) {
  const t = useExtracted();
  const open = useCompany();
  const me = useMe();
  const [isPicking, setIsPicking] = useState(false);

  return (
    me &&
    open && (
      <>
        <Menu onLogout={() => void logout()} person={me}>
          <WhatTheySeeItem />
          <DropdownMenuItem onClick={() => setIsPicking(true)}>
            <LanguagesIcon aria-hidden="true" />
            {t({
              description: "[language-label] What language somebody reads the app in.",
              message: "Language",
            })}
          </DropdownMenuItem>
          <TalkToUsItem />
        </Menu>
        {isPicking && <LanguageSheet company={open.current} onClose={() => setIsPicking(false)} />}
      </>
    )
  );
}

export function CompanySideAccount() {
  return (
    <AfterPage fallback={<PlaceSideAccountSkeleton />}>
      <Account menu={PlaceSideAccount} />
    </AfterPage>
  );
}

export function CompanyBarAccount() {
  return (
    <AfterPage fallback={<PlaceBarAccountSkeleton />}>
      <Account menu={PlaceBarAccount} />
    </AfterPage>
  );
}
