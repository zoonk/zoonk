import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { ExternalLinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A tool, or a guide to it, that opens outside the dashboard. */
export function OutsideToolRow({
  href,
  icon,
  name,
}: {
  href: string;
  icon: React.ReactNode;
  name: string;
}) {
  const t = useExtracted();

  return (
    <a className={LIST_ROW_INTERACTIVE_CLASS} href={href} rel="noreferrer" target="_blank">
      <ListRowIcon>{icon}</ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      <ExternalLinkIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0 self-center"
      />
      <span className="sr-only">{t("Opens in a new tab")}</span>
    </a>
  );
}
