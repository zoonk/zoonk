import "server-only";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SparklesIcon } from "lucide-react";
import { getFormatter } from "next-intl/server";
import { cacheLife } from "next/cache";

/** A page that's the same for everyone can't read the clock as it's drawn. */
async function readThisYear() {
  "use cache";
  cacheLife("catalog");
  return Promise.resolve(new Date().getUTCFullYear());
}

type Update = {
  /** What it opens, or nothing where there's no page about it. */
  href?: string;
  id: string;
  /** Only its month is known, and `publishedAt` is that month's first day. */
  isMonthOnly: boolean;
  publishedAt: string;
  title: string;
};

/** What came out in a product, the newest first. */
export async function UpdateRows({ updates }: { updates: readonly Update[] }) {
  const [format, thisYear] = await Promise.all([getFormatter(), readThisYear()]);

  return (
    <ListGroup as="ul" className="max-w-form">
      {updates.map(({ href, id, isMonthOnly, publishedAt, title }) => {
        const day = new Date(publishedAt);

        const row = (
          <>
            <ListRowIcon>
              <SparklesIcon />
            </ListRowIcon>
            <ListRowContent className="py-3">
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {format.dateTime(day, {
                day: isMonthOnly ? undefined : "numeric",
                month: "short",
                timeZone: "UTC",
                year: day.getUTCFullYear() === thisYear ? undefined : "numeric",
              })}
            </ListRowTrailing>
          </>
        );

        return (
          <li key={id}>
            {href ? <ListRowLink href={href}>{row}</ListRowLink> : <ListRow>{row}</ListRow>}
          </li>
        );
      })}
    </ListGroup>
  );
}
