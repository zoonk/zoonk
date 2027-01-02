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
  CircleUserRoundIcon,
  EyeIcon,
  GlobeIcon,
  LanguagesIcon,
  type LucideIcon,
  SettingsIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AfterPage, useCompany } from "./company-context";
import { FaceSheet } from "./face-sheet";
import { LanguageSheet } from "./my-language";

/** They go by the name they have at this company; the address and the photo are their account's, for them alone. */
function useMe() {
  const open = useCompany();

  if (!open) {
    return null;
  }

  const { drawnFace, personId, personName } = open.current;
  const image = drawnFace ? getFaceAddress(drawnFace) : open.account.image;
  return { ...open.account, id: personId, image, name: personName };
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
        description: "[talk-link] A link that opens an email to us, for a company with a question.",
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
  const [picking, setPicking] = useState<"face" | "language" | null>(null);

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
          <DropdownMenuItem onClick={() => setPicking("face")}>
            <CircleUserRoundIcon aria-hidden="true" />
            {t({
              description:
                "Names a set of small pictures for a screen reader. Somebody picks which one their team sees beside their name.",
              message: "Your picture",
            })}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setPicking("language")}>
            <LanguagesIcon aria-hidden="true" />
            {t({
              description: "[language-label] What language somebody reads the app in.",
              message: "Language",
            })}
          </DropdownMenuItem>
          <TalkToUsItem />
        </Menu>
        {picking === "language" && (
          <LanguageSheet company={open.current} onClose={() => setPicking(null)} />
        )}
        {picking === "face" && (
          <FaceSheet
            account={open.account}
            company={open.current}
            onClose={() => setPicking(null)}
          />
        )}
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
