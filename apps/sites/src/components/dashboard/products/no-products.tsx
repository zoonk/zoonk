import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { PackageIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { AddProduct } from "./add-product";

export function NoProducts(
  adds: Pick<React.ComponentProps<typeof AddProduct>, "language" | "names">,
) {
  const t = useExtracted();

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PackageIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("No products yet")}</h2>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <AddProduct variant="default" {...adds} />
      </EmptyContent>
    </Empty>
  );
}
