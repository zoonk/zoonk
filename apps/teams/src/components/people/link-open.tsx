import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** After somebody sent a link: the page looks for whoever opens it, so they show up while its sender watches. */
export function LinkOpen({ isQuiet }: { isQuiet: boolean }) {
  const t = useExtracted();

  return (
    <>
      {!isQuiet && (
        <ListGroup variant="panel">
          <ListRow className="items-center" role="status">
            <ListRowIcon>
              <LinkIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Whoever opens your link shows up here")}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        </ListGroup>
      )}
      <RefreshUntilReady again={t("Check again")} />
    </>
  );
}
