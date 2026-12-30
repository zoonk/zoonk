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

/** One the company removed comes back by its name, with its page and its courses. */
function AddProductForm({ language, names, sheet }: Adds & { sheet: SheetState }) {
  const t = useExtracted();
  const router = useRouter();
  const { publish, publishing } = usePublish();
  const [draft, setDraft] = useState(() => ({ id: crypto.randomUUID(), line: "", name: "" }));
  const { id, line, name } = draft;

  const named = findProductNamed({ name, names });
  const removed = named?.state === "removed" ? named : null;
  const isReady = removed ?? (!named && isProductName(name) && line.trim() !== "");

  const problems = {
    gone: t("It left with its website. Add that website again to get it back."),
    listed: t("You already have a product with this name."),
    removed: undefined,
  };

  function send() {
    if (!isReady || publishing) {
      return;
    }

    const change = removed
      ? { id: removed.id, model: "Product" as const, restore: true as const }
      : { create: { name, words: { [language]: { line } } }, id, model: "Product" };

    publish({
      message: removed ? t("It’s back on your page") : t({ message: "Added" }),
      onPublished: () => {
        sheet.onDone();
        router.push(`/dashboard/products/${change.id}`);
      },
      save: (keyOf) => publishChangeAction(change, keyOf(change)),
    });
  }

  return (
    <PartDrawer
      busy={publishing}
      footer={
        <EnterButton busy={publishing} disabled={!isReady} size="lg" type="submit">
          {removed
            ? t({
                description: "Brings a product a company removed back to its page.",
                message: "Put back",
              })
            : t({ description: "Adds a product to a company's page.", message: "Add" })}
        </EnterButton>
      }
      onSubmit={send}
      sheet={sheet}
      title={t("New product")}
    >
      <TextField
        label={t({ description: "[item-name] A product's name.", id: "itemName", message: "Name" })}
        maxLength={PAGE_LIMITS.label}
        onChange={(typed) => setDraft({ ...draft, name: typed })}
        problem={named && problems[named.state]}
        value={name}
      />
      {removed ? (
        <p className="text-muted-foreground text-sm">{t("You removed this one before.")}</p>
      ) : (
        <TextField
          isLong
          label={t("Line under its name")}
          maxLength={PAGE_LIMITS.line}
          onChange={(typed) => setDraft({ ...draft, line: typed })}
          value={line}
        />
      )}
    </PartDrawer>
  );
}

export function AddProduct(adds: Adds) {
  const t = useExtracted();
  const { open, sheets } = useSheets();

  return (
    <>
      <Button
        aria-haspopup="dialog"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => open({})}
        variant="outline"
      >
        {t({ description: "Adds a product to a company's page.", message: "Add" })}
      </Button>
      {sheets.map(({ key, state }) => (
        <AddProductForm key={key} sheet={state} {...adds} />
      ))}
    </>
  );
}
