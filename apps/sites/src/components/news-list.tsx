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
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { getFormatter } from "next-intl/server";

type News = Awaited<ReturnType<typeof listSiteNews>>[number];

export async function formatReleaseDay({
  isThisYear,
  releasedMonthOnly,
  releasedOn,
}: Pick<News, "isThisYear" | "releasedMonthOnly" | "releasedOn">): Promise<string> {
  const format = await getFormatter();

  return format.dateTime(new Date(releasedOn), {
    day: releasedMonthOnly ? undefined : "numeric",
    month: "short",
    timeZone: "UTC",
    year: isThisYear ? undefined : "numeric",
  });
}

async function NewsRow({
  current,
  item,
  pictured,
}: {
  current: boolean;
  item: News;
  /** One of the list's products has a picture, so every row keeps room for its own. */
  pictured: boolean;
}) {
  return (
    <ListRowLink current={current} href={`/products/${item.product.slug}`}>
      {pictured && (
        <ListRowLeading>
          <ProductMark image={item.product.imageUrl} name={item.product.name} />
        </ListRowLeading>
      )}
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
  const pictured = news.some(({ product }) => product.imageUrl !== null);

  return (
    <ListGroup>
      {news.map((item, index) => (
        <NewsRow current={highlight && index === 0} item={item} key={item.id} pictured={pictured} />
      ))}
    </ListGroup>
  );
}
