"use client";

import { publishChangeAction } from "@/lib/dashboard/change-actions";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { type TeamProducts } from "@zoonk/core/brands/products/team-products";
import { TextField } from "@zoonk/editor/changes/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PartDrawer } from "../courses/part-drawer";
import { type SheetState, useSheets } from "../courses/use-sheets";
import { usePublish } from "../use-publish";
import { findProductNamed, isProductName } from "./product-named";

type Adds = Pick<TeamProducts, "language" | "names">;

function AddProductForm({ language, names, sheet }: Adds & { sheet: SheetState }) {
  const t = useExtracted();
  const router = useRouter();
  const { publish, publishing } = usePublish();
  const [draft, setDraft] = useState(() => ({ id: crypto.randomUUID(), line: "", name: "" }));
  const { id, line, name } = draft;

  const named = findProductNamed({ name, names });
  const isReady = !named && isProductName(name) && line.trim() !== "";

  const problems = {
    gone: t("It left with its website. Add that website again to get it back."),
    listed: t("You already have a product with this name."),
    removed: t("You removed this product. Put it back under “Removed products”."),
  };

  function send() {
    if (!isReady || publishing) {
      return;
    }

    const change = { create: { name, words: { [language]: { line } } }, id, model: "Product" };

    publish({
      message: t({ message: "Added" }),
      onPublished: () => {
        sheet.onDone();
        router.push(`/dashboard/products/${id}`);
      },
      onUndone: () => router.replace("/dashboard/products"),
      save: (keyOf) => publishChangeAction(change, keyOf(change)),
    });
  }

  return (
    <PartDrawer
      busy={publishing}
      footer={
        <EnterButton busy={publishing} disabled={!isReady} size="lg" type="submit">
          {t({ description: "Adds a product to a company's page.", message: "Add" })}
        </EnterButton>
      }
      onSubmit={send}
      sheet={sheet}
      title={t("New product")}
    >
      <TextField
        label={t({ description: "[item-name] A product's name.", id: "itemName", message: "Name" })}
        maxLength={PAGE_LIMITS.productName}
        onChange={(typed) => setDraft({ ...draft, name: typed })}
        problem={named && problems[named.state]}
        value={name}
      />
      <TextField
        isLong
        label={t("Line under its name")}
        maxLength={PAGE_LIMITS.line}
        onChange={(typed) => setDraft({ ...draft, line: typed })}
        value={line}
      />
    </PartDrawer>
  );
}

export function AddProduct({
  variant = "outline",
  ...adds
}: Adds & Pick<React.ComponentProps<typeof Button>, "variant">) {
  const t = useExtracted();
  const { open, sheets } = useSheets();

  return (
    <>
      <Button
        aria-haspopup="dialog"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => open({})}
        variant={variant}
      >
        {t({ description: "Adds a product to a company's page.", message: "Add" })}
      </Button>
      {sheets.map(({ key, state }) => (
        <AddProductForm key={key} sheet={state} {...adds} />
      ))}
    </>
  );
}
