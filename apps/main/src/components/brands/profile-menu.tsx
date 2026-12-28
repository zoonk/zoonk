"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useShareLink } from "@zoonk/learn/_utils/use-share-link";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { GraduationCapIcon, Share2Icon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What else there is to do with the page: send it to someone, or open it on the company's own site. */
export function ProfileMenu({
  name,
  path,
  site,
}: {
  name: string;
  path: string;
  site: string | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const share = useShareLink();

  return (
    <TaskHeaderMenu>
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
        // oxlint-disable-next-line jsx-a11y/anchor-has-content -- The menu item gives it its words.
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
