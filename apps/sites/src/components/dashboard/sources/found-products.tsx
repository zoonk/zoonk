"use client";

import { takeFindingsAction } from "@/lib/dashboard/document-actions";
import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { CheckList } from "@zoonk/learn/onboarding/choice-list";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePublish } from "../use-publish";
import { type Company, WebsiteMark } from "./website-mark";
import { WebsitePanel } from "./website-panel";

export type Findings = {
  products: { key: string; line: string; name: string }[];
  revision: string;
};

/** What a website offers that the company's page doesn't have yet, for it to add or leave. */
export function FoundProducts({
  company,
  document,
  findings: { products, revision },
}: {
  company: Company;
  document: DocumentSummary;
  findings: Findings;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { publish, publishing } = usePublish();
  const [picked, setPicked] = useState(products.map((product) => product.key));
  const [only, ...others] = products;
  const isOne = only !== undefined && others.length === 0;

  function take(keys: string[]) {
    publish({
      message: keys.length > 0 ? t("Added to your page") : t("Not added"),
      onPublished: () => router.replace("/dashboard/sources"),
      save: () =>
        takeFindingsAction({ id: document.id, takeFindings: { products: keys, revision } }),
    });
  }

  return (
    <>
      {isOne ? (
        <WebsitePanel
          mark={<WebsiteMark className="size-20" company={company} document={document} />}
        >
          <h2 className="text-title wrap-anywhere">{only.name}</h2>
          <p className="text-muted-foreground max-w-sm text-base text-balance">{only.line}</p>
        </WebsitePanel>
      ) : (
        <CheckList
          choices={products.map(({ key, line, name }) => ({
            description: line,
            label: name,
            value: key,
          }))}
          label={t("Products")}
          numberKeys={false}
          onChange={setPicked}
          readOnly={publishing}
          value={picked}
        />
      )}
      <BottomBar>
        <BottomBarActions>
          <Button disabled={publishing} onClick={() => take([])} size="lg" variant="outline">
            {t({
              description: "Leaves the products we found on a website out of the company's page.",
              message: "No, thanks",
            })}
          </Button>
          <EnterButton
            busy={publishing}
            disabled={picked.length === 0}
            onClick={() => take(picked)}
            size="lg"
          >
            {isOne
              ? t("Add to your page")
              : t("Add {count, number} to your page", { count: picked.length })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
