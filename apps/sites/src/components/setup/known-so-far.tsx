"use client";

import { type AcademyMaterial } from "@zoonk/core/brands/pages/get-academy-material";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleHelpIcon, LifeBuoyIcon, type LucideIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Company } from "../dashboard/sources/website-mark";

function Known({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-sm font-semibold">{label}</h3>
      {children}
    </div>
  );
}

function Facts({ facts }: { facts: { id: string; isNew?: boolean; name: string }[] }) {
  const t = useExtracted();

  return (
    <ul className="flex flex-wrap gap-2">
      {facts.map(({ id, isNew = false, name }) => (
        <li
          className={cn(
            "bg-background flex min-h-10 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium",
            isNew && "ring-success ring-1 ring-inset",
          )}
          key={id}
        >
          <span className="min-w-0 wrap-anywhere">{name}</span>
          {isNew && (
            <span className="text-success-text text-xs">
              {t({
                description:
                  "[found-just-now] On a product a company sells: we just found it on the website they added.",
                id: "foundJustNow",
                message: "New",
              })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Nothing yet, and what would fill it. */
function Gap({ icon: Icon, label, onAdd }: { icon: LucideIcon; label: string; onAdd: () => void }) {
  return (
    <button
      aria-label={label}
      className="border-input text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex h-10 w-full items-center justify-center rounded-lg border border-dashed outline-none focus-visible:ring-[3px]"
      onClick={onAdd}
      type="button"
    >
      <Icon aria-hidden="true" className="size-4" />
    </button>
  );
}

/** What the academy can be written from, with its gaps in sight, beside the ways to fill them. */
export function KnownSoFar({
  company,
  material: { products, questions, sources },
  onAddHelp,
  onAddQuestions,
}: {
  company: Company;
  material: AcademyMaterial;
  onAddHelp: () => void;
  onAddQuestions: () => void;
}) {
  const t = useExtracted();

  // Nothing is written from a website until the company shows it's its own.
  const guides = sources.filter(
    ({ readAt, website }) => readAt !== null && (!website || (website.isOwn && !website.isMain)),
  );

  return (
    <aside className="bg-muted hidden flex-col gap-7 rounded-2xl p-6 lg:flex">
      <div className="flex items-center gap-3">
        <CompanyMark
          className="size-9"
          color={company.color}
          logo={company.logo}
          name={company.name}
        />
        <h2 className="text-lg font-semibold tracking-tight">
          {t({
            description:
              "Title of a panel with what we found out about a company from the websites and files it gave us.",
            message: "What we know so far",
          })}
        </h2>
      </div>
      {products.length > 0 && (
        <Known
          label={t({
            description: "Title over the names of a company's products and services.",
            message: "What you sell",
          })}
        >
          <Facts facts={products} />
        </Known>
      )}
      <Known
        label={t({
          description:
            "Title over the guides and files that say how to use what a company sells. Empty until it gives us one.",
          message: "How to use it",
        })}
      >
        {guides.length > 0 ? (
          <Facts facts={guides.map(({ id, title }) => ({ id, name: title }))} />
        ) : (
          <Gap icon={LifeBuoyIcon} label={t("Help center or guides")} onAdd={onAddHelp} />
        )}
      </Known>
      <Known
        label={t({
          description:
            "Title over the questions a company's customers ask most. Empty until it gives us some.",
          message: "What customers ask",
        })}
      >
        {questions.length > 0 ? (
          <Facts facts={questions.map(({ id, title }) => ({ id, name: title }))} />
        ) : (
          <Gap icon={CircleHelpIcon} label={t("What customers ask you")} onAdd={onAddQuestions} />
        )}
      </Known>
    </aside>
  );
}
