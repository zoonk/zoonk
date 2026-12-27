import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { KeyRoundIcon, type LucideIcon, TicketIcon, UsersRoundIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { getReturnAppUrl, isOpeningSchool, isSchoolsApp } from "../../_utils/return-app";

function Way({ href, icon: Icon, label }: { href: string; icon: LucideIcon; label: string }) {
  return (
    <a
      className="hover:bg-muted focus-visible:ring-ring/50 -mx-3 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-[3px]"
      href={href}
    >
      <Icon aria-hidden="true" className="text-muted-foreground size-4" />
      <span className="flex-1">{label}</span>
      <RowChevron />
    </a>
  );
}

/** For someone who came from the schools app: a child and most families have no account, and an invitation says who it's for. */
export async function SchoolWays({ redirectTo }: { redirectTo: Promise<string | null> }) {
  const [t, address] = await Promise.all([getExtracted(), redirectTo]);
  const url = getReturnAppUrl(address);

  if (!isSchoolsApp(url) || isOpeningSchool(address)) {
    return null;
  }

  return (
    <nav aria-label={t("Other ways in")} className="flex flex-col border-t pt-3">
      <Way href={new URL("/student", url).href} icon={KeyRoundIcon} label={t("I’m a student")} />
      <Way
        href={new URL("/family", url).href}
        icon={UsersRoundIcon}
        label={t("I’m a parent or guardian")}
      />
      <Way href={new URL("/join", url).href} icon={TicketIcon} label={t("I have an invitation")} />
    </nav>
  );
}
