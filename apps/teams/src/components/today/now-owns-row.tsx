import { useDateWords } from "@/components/given/day";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getToday } from "@/lib/today-reads";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { KeyRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

function DayOff({ day, today }: { day: Date; today: Date }) {
  const t = useExtracted();
  const words = useDateWords(today);

  return (
    <ListRowDescription>
      {t({
        description:
          "Under “You’re the owner now”, for somebody whose last day was said before that. {day} is a date, such as April 15.",
        message: "{day} isn’t your last day anymore",
        values: { day: words(toIsoDay(day)) },
      })}
    </ListRowDescription>
  );
}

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
            {mine.data.nowOwns.wasLeavingOn && (
              <DayOff day={mine.data.nowOwns.wasLeavingOn} today={mine.data.today} />
            )}
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    )
  );
}
