"use client";

import { publishChangeAction } from "@/lib/dashboard/change-actions";
import { type TeamProduct } from "@zoonk/core/brands/products/team-products";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { usePublish } from "../use-publish";

/** Its courses leave the page with it, so what says it's done says that too, beside its Undo. */
export function RemoveProduct({
  courseCount,
  id,
}: Pick<TeamProduct, "courseCount"> & { id: string }) {
  const t = useExtracted();
  const router = useRouter();
  const { publish, publishing } = usePublish();
  const change = { archive: true as const, id, model: "Product" };

  return (
    <Button
      busy={publishing}
      onClick={() =>
        publish({
          message: t({
            description:
              "Once a product left a company's page. {count} is how many courses left with it.",
            message:
              "{count, plural, =0 {Removed} one {Removed, with its course} other {Removed, with its # courses}}",
            values: { count: courseCount },
          }),
          onPublished: () => router.replace("/dashboard/products"),
          save: (keyOf) => publishChangeAction(change, keyOf(change)),
        })
      }
      size="bar"
      variant="outline"
    >
      {t({
        description: "Takes a product off a company's page. Its picture has a “Remove” of its own.",
        message: "Remove product",
      })}
    </Button>
  );
}
