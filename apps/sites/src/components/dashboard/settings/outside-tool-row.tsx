import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { ExternalLinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function OutsideToolRow({
  description,
  href,
  icon,
  name,
}: {
  description?: string;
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
        {description && <ListRowDescription>{description}</ListRowDescription>}
      </ListRowContent>
      <ExternalLinkIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0 self-center"
      />
      <span className="sr-only">{t("Opens in a new tab")}</span>
    </a>
  );
}
