"use client";

import { getFaceAddress } from "@/components/look/to-face-person";
import { getCompanyPath } from "@/lib/company-paths";
import { PLACE_PATHS, runsCompany } from "@/lib/places";
import { SendFeedbackItem } from "@zoonk/learn/feedback/report-problem-item";
import { LearnLink } from "@zoonk/learn/learn-link";
import {
  PlaceBarAccount,
  PlaceBarAccountSkeleton,
  PlaceSideAccount,
  PlaceSideAccountSkeleton,
} from "@zoonk/learn/shell/place-account";
import { logout } from "@zoonk/learner-web/lib/logout";
import { DropdownMenuItem, DropdownMenuSeparator } from "@zoonk/ui/components/dropdown-menu";
import {
  AwardIcon,
  EyeIcon,
  GlobeIcon,
  LanguagesIcon,
  type LucideIcon,
  SettingsIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AfterPage, useCompany } from "./company-context";
import { LanguageSheet } from "./my-language";

/** They go by the name they have at this company; the address and the photo are their account's, for them alone. */
function useMe() {
  const open = useCompany();

  if (!open) {
    return null;
  }

  const { drawnFace, personId: id, personName: name } = open.current;
  const image = drawnFace ? getFaceAddress(drawnFace) : open.account.image;
  return { ...open.account, id, image, name };
}

function PageItem({ icon: Icon, label, path }: { icon: LucideIcon; label: string; path: string }) {
  const open = useCompany();

  return (
    open && (
      <DropdownMenuItem render={<LearnLink href={getCompanyPath(open.current.address, path)} />}>
        <Icon aria-hidden="true" />
        {label}
      </DropdownMenuItem>
    )
  );
}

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

/** What's only theirs. `hasSettings` where no sidebar holds them. */
function Account({
  hasSettings = false,
  menu: Menu,
}: {
  hasSettings?: boolean;
  menu: typeof PlaceBarAccount;
}) {
  const t = useExtracted();
  const open = useCompany();
  const me = useMe();
  const [isPicking, setIsPicking] = useState(false);

  return (
    me &&
    open && (
      <>
        <Menu onLogout={() => void logout()} person={me}>
          {hasSettings && runsCompany(open.current) && (
            <>
              <PageItem icon={SettingsIcon} label={t("Settings")} path={PLACE_PATHS.settings} />
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem render={<a href={open.ownZoonkUrl} />}>
            <GlobeIcon aria-hidden="true" />
            {t({
              description:
                "Row that opens somebody's private learning on zoonk.com, apart from their company's.",
              message: "Learn anything you want",
            })}
          </DropdownMenuItem>
          <PageItem
            icon={AwardIcon}
            label={t({
              description:
                "Row that opens the certificates of whoever is reading, from work and elsewhere.",
              message: "Your certificates",
            })}
            path="/courses/certificates"
          />
          <PageItem icon={EyeIcon} label={t("Who sees what")} path="/what-they-see" />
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
      <Account hasSettings menu={PlaceBarAccount} />
    </AfterPage>
  );
}
