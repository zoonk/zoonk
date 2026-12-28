"use client";

import { publishPagePartAction } from "@/lib/dashboard/change-actions";
import { type TeamProducts } from "@zoonk/core/brands/products/team-products";
import {
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SortableGrip, SortableList } from "@zoonk/learn/_components/sortable-list";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { orderEdit } from "../order-edit";
import { usePublish } from "../use-publish";

/** What the company offers, in its page's order, each opening what its page says. */
export function ProductRows({
  language,
  pageId,
  saved,
}: Pick<TeamProducts, "language" | "pageId"> & { saved: TeamProducts["products"] }) {
  const t = useExtracted();
  const { publish } = usePublish();
  const [products, draw] = useOptimistic(saved);
  const canMove = pageId !== null && products.length > 1;

  function reorder(ids: readonly string[]) {
    const [edit] = pageId
      ? orderEdit({
          id: pageId,
          model: "BrandPage",
          op: "setProducts",
          saved: products.map(({ id }) => id),
          wanted: ids,
        })
      : [];

    if (edit) {
      publish({
        message: t("New order saved"),
        onStart: () => draw(ids.flatMap((id) => products.find((row) => row.id === id) ?? [])),
        save: () => publishPagePartAction({ edits: [edit] }),
      });
    }
  }

  return (
    <SortableList
      items={products.map(({ id, name }) => ({ id, label: name }))}
      label={t("Products")}
      onReorder={reorder}
      renderItem={({ id }) => {
        const product = products.find((row) => row.id === id);

        return (
          product && (
            <div className="flex items-center gap-1.5">
              {canMove && <SortableGrip label={t("Move “{title}”", { title: product.name })} />}
              <ListRowLink className="min-w-0 flex-1" href={`/dashboard/products/${id}`}>
                <ListRowLeading>
                  <ProductMark image={product.imageUrl} name={product.name} />
                </ListRowLeading>
                <ListRowContent>
                  <ListRowTitle className="wrap-anywhere">{product.name}</ListRowTitle>
                  {product.line && (
                    <ListRowDescription lang={language}>{product.line}</ListRowDescription>
                  )}
                </ListRowContent>
              </ListRowLink>
            </div>
          )
        );
      }}
      variant="rows"
    />
  );
}
