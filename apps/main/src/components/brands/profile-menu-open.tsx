"use client";

import { type MenuPress, TaskHeaderMenu } from "@zoonk/learn/_components/task-header-menu";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useShareLink } from "@zoonk/learn/_utils/use-share-link";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { GraduationCapIcon, Share2Icon } from "lucide-react";
import { useExtracted } from "next-intl";

export type ProfileMenuProps = { name: string; path: string; site: string | null };

/** The menu from its first press on, which opens it. */
export function ProfileMenuOpen({
  name,
  opensWith,
  path,
  site,
}: ProfileMenuProps & { opensWith: MenuPress }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const share = useShareLink();

  return (
    <TaskHeaderMenu opensWith={opensWith}>
      <DropdownMenuItem
        onClick={() => {
          const url = new URL(getPathname({ href: path, locale }), globalThis.location.href);
          void share({ title: name, url: url.toString() });
        }}
      >
        <Share2Icon aria-hidden="true" />
        {t("Share")}
      </DropdownMenuItem>
      {site && (
        <DropdownMenuItem render={<a href={site} />}>
          <GraduationCapIcon aria-hidden="true" />
          {t({
            description:
              "Opens the site where a company teaches its customers, at its own address.",
            message: "Go to its own site",
          })}
        </DropdownMenuItem>
      )}
    </TaskHeaderMenu>
  );
}
