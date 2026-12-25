import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getToday } from "@/lib/today-reads";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { KeyRoundIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** For a week from the day the last owner deleted their account, above whatever Today is for them. */
export async function NowOwnsRow({ params }: { params: Promise<{ company: string }> }) {
  const [t, { address, role }] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "today" }),
  ]);

  const mine = role === "owns" ? await getToday(address) : null;

  return (
    mine?.status === "ready" &&
    mine.data.nowOwns && (
      <ListGroup>
        <ListRowLink href={getCompanyPath(address, "/settings/billing")}>
          <ListRowIcon>
            <KeyRoundIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "On a company's Today, for whoever ran it when its last owner left. Opens its plan and bills.",
                message: "You’re the owner now",
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    )
  );
}
