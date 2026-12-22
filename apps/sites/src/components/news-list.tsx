import { type listSiteNews } from "@zoonk/core/brands/sites/site-content";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { ProductMark } from "@zoonk/learn/company/company-mark";
import { getFormatter } from "next-intl/server";

type News = Awaited<ReturnType<typeof listSiteNews>>[number];

export async function formatReleaseDay({
  releasedMonthOnly,
  releasedOn,
}: Pick<News, "releasedMonthOnly" | "releasedOn">): Promise<string> {
  const format = await getFormatter();

  return format.dateTime(new Date(releasedOn), {
    day: releasedMonthOnly ? undefined : "numeric",
    month: "short",
    timeZone: "UTC",
    year:
      new Date(releasedOn).getUTCFullYear() === new Date().getUTCFullYear() ? undefined : "numeric",
  });
}

async function NewsRow({ current, item }: { current: boolean; item: News }) {
  return (
    <ListRowLink current={current} href={`/products/${item.product.slug}`}>
      <ListRowLeading>
        <ProductMark image={item.product.imageUrl} name={item.product.name} />
      </ListRowLeading>
      <ListRowContent className="py-3">
        <ListRowTitle>{item.name}</ListRowTitle>
        <ListRowDescription>{item.product.name}</ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>{await formatReleaseDay(item)}</ListRowTrailing>
    </ListRowLink>
  );
}

/** What a company released, the newest first; `highlight` marks the one the page's action opens. */
export function NewsList({
  highlight = false,
  news,
}: {
  highlight?: boolean;
  news: readonly News[];
}) {
  return (
    <ListGroup>
      {news.map((item, index) => (
        <NewsRow current={highlight && index === 0} item={item} key={item.id} />
      ))}
    </ListGroup>
  );
}
