"use client";

import { publishChangeAction } from "@/lib/dashboard/change-actions";
import { type ProductName } from "@zoonk/core/brands/products/team-products";
import { LIST_ROW_CLASS, ListRowContent, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { ArchiveIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { FoldedRows } from "../folded-rows";
import { usePublish } from "../use-publish";

function RemovedProduct({ product: { id, imageUrl, name } }: { product: ProductName }) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const change = { id, model: "Product" as const, restore: true as const };

  return (
    <li className={cn(LIST_ROW_CLASS, "items-center")}>
      <ProductMark className="my-2 opacity-60" image={imageUrl} name={name} />
      <ListRowContent>
        <ListRowTitle className="text-muted-foreground wrap-anywhere">{name}</ListRowTitle>
      </ListRowContent>
      <Button
        aria-label={t("Put “{title}” back", { title: name })}
        busy={publishing}
        onClick={() =>
          publish({
            message: t("It’s back on your page"),
            save: (keyOf) => publishChangeAction(change, keyOf(change)),
          })
        }
        size="sm"
        variant="outline"
      >
        {t({
          description: "Brings a product a company removed back to its page.",
          message: "Put back",
        })}
      </Button>
    </li>
  );
}

/** What the company took off its page, each one press from where it was, with its courses. */
export function RemovedProducts({ names }: { names: readonly ProductName[] }) {
  const t = useExtracted();
  const removed = names.filter(({ state }) => state === "removed");

  return (
    removed.length > 0 && (
      <FoldedRows
        count={removed.length}
        icon={<ArchiveIcon aria-hidden="true" />}
        title={t({
          description: "Title of the folded list of products a company took off its page.",
          message: "Removed products",
        })}
      >
        {removed.map((product) => (
          <RemovedProduct key={product.id} product={product} />
        ))}
      </FoldedRows>
    )
  );
}
