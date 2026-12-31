"use client";

import { publishPagePartAction } from "@/lib/dashboard/change-actions";
import { addProductPictureAction } from "@/lib/dashboard/page-actions";
import { type TeamProduct } from "@zoonk/core/brands/products/team-products";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { PictureField, usePictureProblems } from "@zoonk/learner-web/company/picture-field";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { usePublish } from "../use-publish";

export function ProductPicture({
  product: { id, imageUrl, name },
}: {
  product: Pick<TeamProduct["product"], "id" | "imageUrl" | "name">;
}) {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const problems = usePictureProblems();
  const { publish, publishing } = usePublish();
  const [sending, startTransition] = useTransition();

  function change(pictureId: string | null) {
    publish({
      message: t("Updated"),
      save: () =>
        publishPagePartAction({
          edits: [{ id, model: "Product", setPicture: pictureId, was: { setPicture: imageUrl } }],
        }),
    });
  }

  function send(file: File) {
    startTransition(async () => {
      const { data } = await safeAsync(() => addProductPictureAction({ file, productId: id }));

      if (data?.status === "added") {
        change(data.id);
        return;
      }

      const problem = data && problems[data.status];

      if (problem) {
        showErrorToast(problem);
      } else {
        onFailed();
      }
    });
  }

  return (
    <PictureField
      busy={sending || publishing}
      label={
        imageUrl
          ? t({ description: "Picks another picture for a product.", message: "Change picture" })
          : t({ description: "Picks a picture for a product.", message: "Add picture" })
      }
      onPick={send}
      onRemove={imageUrl ? () => change(null) : undefined}
    >
      <ProductMark className="size-14" image={imageUrl} name={name} />
    </PictureField>
  );
}
