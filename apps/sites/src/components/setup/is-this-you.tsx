"use client";

import { useCorrectedCompany } from "@/lib/use-corrections";
import { MAX_COMPANY_NAME } from "@zoonk/core/brands/pages/corrections-contract";
import { type FoundCompany } from "@zoonk/core/brands/pages/get-found-company";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { type DrawnLook } from "@zoonk/ui/lib/company-look";
import { CompanyCard } from "@zoonk/ui/patterns/company-page/company-card";
import { LookScope } from "@zoonk/ui/patterns/company-page/look-scope";
import { BRANDS_URL } from "@zoonk/utils/url";
import { PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Arrives } from "../arrives";
import { EditCompany } from "./edit-company";
import { SetupScreen } from "./setup-screen";

function Product({ name, onRemove }: { name: string; onRemove: () => void }) {
  const t = useExtracted();

  return (
    <li className="border-input min-h-control flex max-w-full items-center gap-1 rounded-lg border ps-3.5 pe-1 text-sm font-medium">
      <span className="min-w-0 wrap-anywhere">{name}</span>
      <Button
        aria-label={t("Remove {title}", { title: name })}
        className="text-muted-foreground size-7 shrink-0"
        onClick={onRemove}
        size="icon"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </li>
  );
}

/** Who we think the company is, from its website alone, before anyone says it's theirs. */
export function IsThisYou({
  color,
  found,
  look,
}: {
  color: string | null;
  found: FoundCompany;
  look: DrawnLook | null;
}) {
  const t = useExtracted();
  const company = useCorrectedCompany(found);
  const [editing, setEditing] = useState<"company" | "product" | null>(null);
  const close = () => setEditing(null);

  const addLabel = t({
    description:
      "Names the box where a company types one more thing it sells, and the button that opens it.",
    message: "Add something you sell",
  });

  return (
    <SetupScreen
      actions={
        <EnterLink className="grow lg:grow-0" href="/claim" size="lg">
          {t({
            description:
              "[this-is-us] The button that answers “Is this you?”, under a company's name, logo and what it sells.",
            id: "thisIsUs",
            message: "Yes",
          })}
        </EnterLink>
      }
      back={BRANDS_URL}
      step="company"
      title={t({
        description:
          "Title over a company's name, logo and what it sells, which we read on its website. Asks whoever typed the website whether it's their company.",
        message: "Is this you?",
      })}
    >
      <Arrives className="flex flex-col gap-8">
        <LookScope className="bg-transparent" look={look}>
          <CompanyCard
            hasLook={look !== null}
            line={company.line}
            mark={<CompanyMark className="size-16" color={color} name={company.name} />}
            name={company.name}
          >
            <Button onClick={() => setEditing("company")} size="sm" variant="outline">
              <PencilIcon aria-hidden="true" data-icon="inline-start" />
              {t("Edit")}
            </Button>
          </CompanyCard>
        </LookScope>

        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title over the names of a company's products and services.",
              message: "What you sell",
            })}
          </PageSectionTitle>
          <div className="flex flex-wrap items-center gap-2">
            <ul className="contents">
              {company.products.map((product) => (
                <Product
                  key={product.id}
                  name={product.name}
                  onRemove={() => company.remove(product.id)}
                />
              ))}
            </ul>
            <Button
              aria-label={addLabel}
              onClick={() => setEditing("product")}
              size="icon-bar"
              variant="ghost"
            >
              <PlusIcon aria-hidden="true" />
            </Button>
          </div>
        </PageSection>
      </Arrives>

      {editing === "company" && (
        <EditCompany
          company={{ line: company.line ?? "", name: company.name }}
          onClose={close}
          onSave={company.rename}
        />
      )}
      {editing === "product" && (
        <EditTextDialog
          label={addLabel}
          maxLength={MAX_COMPANY_NAME}
          onClose={close}
          onSave={(name) => {
            company.add(name);
            return Promise.resolve(true);
          }}
          title={addLabel}
          value=""
        />
      )}
    </SetupScreen>
  );
}
