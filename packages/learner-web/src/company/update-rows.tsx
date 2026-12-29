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
import { formatIsoDate } from "@zoonk/utils/date-format";
import { SparklesIcon } from "lucide-react";
import { cacheLife } from "next/cache";
import { getAppLocale } from "../i18n/locale";

/** A page that's the same for everyone can't read the clock as it's drawn. */
async function readToday() {
  "use cache";
  cacheLife("catalog");
  return new Date().toISOString().slice(0, "2027-01-01".length);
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
  const [locale, today] = await Promise.all([getAppLocale(), readToday()]);

  return (
    <ListGroup as="ul" className="max-w-form">
      {updates.map(({ href, id, isMonthOnly, publishedAt, title }) => {
        const row = (
          <>
            <ListRowIcon>
              <SparklesIcon />
            </ListRowIcon>
            <ListRowContent className="py-3">
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {formatIsoDate({
                isoDate: publishedAt.slice(0, today.length),
                locale,
                role: isMonthOnly ? "rowMonth" : "row",
                today,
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
