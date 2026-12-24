import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { useDailyLimitWords } from "./use-daily-limit-words";

/** What a website brought to the company's page, each opening there. */
export function WebsiteProducts({
  isUnread,
  products,
}: Pick<DocumentSummary, "products"> & {
  /** Nobody has looked yet: the company had its readings for today. */
  isUnread: boolean;
}) {
  const t = useExtracted();
  const limited = useDailyLimitWords();

  if (products.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {isUnread
          ? limited
          : t({
              description:
                "On a company's other website that offers nothing its page doesn't have already.",
              message: "Nothing new here for your page.",
            })}
      </p>
    );
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("On your page")}</PageSectionTitle>
      <ListGroup>
        {products.map(({ id, name, slug }) => (
          <ListRowLink href={`/products/${slug}`} key={id}>
            <ListRowLeading>
              <ProductMark className="size-6" image={null} name={name} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle className="wrap-anywhere">{name}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}
