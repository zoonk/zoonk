"use client";

import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { SocialLinks } from "@zoonk/ui/patterns/person-page/social-links";
import { GlobeIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Link } from "../../i18n/navigation";
import { ProfileHeader } from "../../profile/profile-header";
import { PersonBelt } from "../person-belt";
import { PERSON_MARK_CLASS } from "../person-header";
import { PersonHeadline } from "../person-headline";
import { useOwnPage } from "./own-page-context";
import { detailsSheet, photoSheet } from "./own-sheets";

const ADDRESS_CLASS =
  "hover:text-foreground focus-visible:ring-ring/50 hit-area relative flex min-w-0 items-center gap-1.5 rounded-sm transition-colors outline-none focus-visible:ring-[3px]";

/** Where the page is: ours, then the person's own, which opens where it's set up. */
function Addresses() {
  const t = useExtracted();
  const { page } = useOwnPage();
  const { addresses } = page;

  if (!addresses) {
    return null;
  }

  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5">
      <span className="flex min-w-0 items-center gap-1.5">
        <ZoonkLogo aria-hidden="true" className="size-4 shrink-0" />
        <span className="truncate">{addresses.page.label}</span>
      </span>
      <Link className={ADDRESS_CLASS} href="/page/domain">
        <GlobeIcon aria-hidden="true" className="size-4 shrink-0" />
        <span className="truncate">
          {addresses.site?.label ??
            t({
              description:
                "Beside the address of somebody's page: opens where they get one of their own, such as yourname.com.",
              message: "Get your own address",
            })}
        </span>
        {addresses.siteState === "needsPlus" && (
          <span className="shrink-0 text-xs">{t("With a subscription")}</span>
        )}
      </Link>
    </span>
  );
}

/** What others see at the top, once they can, with who sees it now. */
export function OwnHeader({ onEdit, onPhoto }: { onEdit: () => void; onPhoto: () => void }) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const isPublic = page.state === "public";
  const links = page.links.filter(({ isShown }) => isShown);

  return (
    <ProfileHeader
      facts={
        <>
          {!isPublic && (
            <span className="flex items-center gap-1.5">
              <LockIcon aria-hidden="true" className="size-4" />
              {t({
                description: "Beside something on one's own page that nobody else can see.",
                message: "Only you see this",
              })}
            </span>
          )}
          {page.place && page.showsPlace && <span>{page.place}</span>}
          {page.belt && page.showsBelt && <PersonBelt belt={page.belt} />}
          {links.length > 0 && <SocialLinks links={links.map(({ url }) => url)} />}
          <Addresses />
        </>
      }
      headline={page.now && <PersonHeadline now={page.now} />}
      isVerified={page.isVerified}
      line={
        page.line ?? (
          <button
            {...detailsSheet.opener}
            className="hover:text-foreground focus-visible:ring-ring/50 hit-area relative rounded-sm transition-colors outline-none focus-visible:ring-[3px]"
            onClick={onEdit}
            type="button"
          >
            {t({
              description: "On one's own page, in the place of a line they haven't written yet.",
              message: "Add a line about you",
            })}
          </button>
        )
      }
      mark={
        <button
          {...photoSheet.opener}
          className="press focus-visible:ring-ring/50 relative block rounded-full outline-none focus-visible:ring-[3px]"
          onClick={onPhoto}
          type="button"
        >
          <PersonPhoto
            className={cn(
              PERSON_MARK_CLASS,
              page.photoState === "hidden" && isPublic && "opacity-50",
            )}
            name={page.name}
            photo={page.photoState === "needsUpload" ? null : page.photoUrl}
          />
          <span className="sr-only">
            {t({ description: "Over somebody's own photo for their page.", message: "Your photo" })}
          </span>
        </button>
      }
      name={
        page.name ||
        t({ description: "Somebody's own page about themselves.", message: "Your page" })
      }
    />
  );
}
