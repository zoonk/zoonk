import { CopyButton } from "@zoonk/dashboard/page/copy-button";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { GlobeIcon, LanguagesIcon, LinkIcon, type LucideIcon, TicketIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PagePreview } from "./page-preview";

function NextRow({
  children,
  href,
  icon: Icon,
}: {
  children: string;
  href: string;
  icon: LucideIcon;
}) {
  return (
    <ListRowLink href={href}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

/** Before anyone comes: the page to share, and what makes it better. The page works without any of it. */
export function FreshHome({
  address,
  canManage,
  isOwner,
  ...preview
}: Omit<React.ComponentProps<typeof PagePreview>, "className"> & {
  address: string;
  canManage: boolean;
  isOwner: boolean;
}) {
  const t = useExtracted();

  return (
    <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="bg-muted flex flex-col gap-5 rounded-2xl p-4 sm:p-8">
        <span className="bg-background border-input flex min-h-9 w-fit max-w-full items-center gap-2 rounded-lg border ps-3 pe-1 text-sm font-medium">
          <GlobeIcon aria-hidden="true" className="size-4 shrink-0" />
          <a className="truncate outline-offset-4" href="/" rel="noopener" target="_blank">
            {address}
          </a>
          <CopyButton label={t("address")} value={`https://${address}`} />
        </span>
        <PagePreview {...preview} />
      </div>
      {canManage && (
        <PageSection>
          <PageSectionTitle>{t("Make it better")}</PageSectionTitle>
          <ListGroup>
            <NextRow href="/dashboard/problems/tickets" icon={TicketIcon}>
              {t("Add your support tickets")}
            </NextRow>
            <NextRow href="/dashboard/settings/languages" icon={LanguagesIcon}>
              {t("Choose your languages")}
            </NextRow>
            {isOwner && (
              <NextRow href="/dashboard/settings/domain" icon={LinkIcon}>
                {t("Use your own address")}
              </NextRow>
            )}
          </ListGroup>
        </PageSection>
      )}
    </div>
  );
}
