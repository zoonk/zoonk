import { ACADEMY_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { ExternalLinkIcon, GlobeIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The page outlives the subscription, at the address it always had. */
export function PublicAddress({ address }: { address: string }) {
  const t = useExtracted();

  return (
    <ListGroup>
      <a
        className={LIST_ROW_INTERACTIVE_CLASS}
        href={ACADEMY_PATH}
        rel="noreferrer"
        target="_blank"
      >
        <ListRowIcon>
          <GlobeIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{address}</ListRowTitle>
          <ListRowDescription>
            {t("Still open. Learners use their own Zoonk plan.")}
          </ListRowDescription>
        </ListRowContent>
        <ExternalLinkIcon aria-hidden="true" className="text-faint size-4 shrink-0 self-center" />
      </a>
    </ListGroup>
  );
}
