"use client";

import { type BrandRequestView } from "@zoonk/core/brands/problems/brand-request-contract";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Fact, FactList } from "@zoonk/ui/patterns/company-page/step-screen";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { PageSection, PageSectionTitle } from "../_components/page";

type SentFile = BrandRequestView["files"][number];

/** A person's file by what it is: they know which one they sent. */
function useFileLabel() {
  const t = useExtracted();

  return function fileLabel(files: readonly SentFile[]): string {
    const [first] = files;

    if (first?.kind === "photo" && files.length === 1) {
      return t({
        description: "The name of a line saying what we saw in the photo a person sent.",
        message: "Your photo",
      });
    }

    return files.length > 1 ? t("Your files") : t("Your file");
  };
}

function PendingLine({ className }: { className: string }) {
  return (
    <span aria-hidden="true" className="flex h-6 items-center">
      <Skeleton as="span" className={className} />
    </span>
  );
}

/**
 * What a person's request came to, filled in as it's understood: their own words first, then the
 * need in general words, and the one line that matters from what they sent.
 */
export function RequestFacts({ request }: { request: BrandRequestView }) {
  const t = useExtracted();
  const fileLabel = useFileLabel();
  const { fileLine, files, need, status, words } = request;
  const reading = status === "reading";
  const goal = need ?? words;

  return (
    <FactList>
      {(goal || reading) && (
        <Fact
          label={t({
            description:
              "The name of a line with what a person wants to get done, on a company's page.",
            message: "Your goal",
          })}
        >
          {goal ? (
            goal.charAt(0).toUpperCase() + goal.slice(1)
          ) : (
            <PendingLine className="h-3.5 w-48 rounded-sm" />
          )}
        </Fact>
      )}
      {(fileLine || (reading && files.length > 0)) && (
        <Fact label={fileLabel(files)}>
          {fileLine ?? <PendingLine className="h-3.5 w-56 max-w-full rounded-sm" />}
        </Fact>
      )}
    </FactList>
  );
}

const PENDING_PRODUCTS = ["w-24", "w-32", "w-20"];

function PendingProducts() {
  return (
    <ListGroup aria-hidden="true">
      {PENDING_PRODUCTS.map((width) => (
        <ListRow key={width}>
          <ListRowLeading>
            <Skeleton className="size-10 rounded-[22%]" />
          </ListRowLeading>
          <ListRowContent className="py-3">
            <span className="flex h-6 items-center">
              <Skeleton as="span" className={`h-3.5 rounded-sm ${width}`} />
            </span>
            <span className="flex h-5 items-center">
              <Skeleton as="span" className="h-3 w-44 max-w-full rounded-sm" />
            </span>
          </ListRowContent>
        </ListRow>
      ))}
    </ListGroup>
  );
}

/** What the company makes that helps, each with why in one line. */
export function RequestProducts({ request }: { request: BrandRequestView }) {
  const t = useExtracted();
  const reading = request.status === "reading";

  if (!reading && request.products.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle className="text-base">
        {t({
          description:
            "The title over a company's products that help with what a person wants to get done.",
          message: "What will help",
        })}
      </PageSectionTitle>
      {reading ? (
        <PendingProducts />
      ) : (
        <ListGroup>
          {request.products.map((product) => (
            <ListRow key={product.id}>
              <ListRowLeading>
                <ProductMark image={product.imageUrl} name={product.name} />
              </ListRowLeading>
              <ListRowContent className="py-3">
                <ListRowTitle className="text-base">{product.name}</ListRowTitle>
                <ListRowDescription className="text-sm">{product.line}</ListRowDescription>
              </ListRowContent>
            </ListRow>
          ))}
        </ListGroup>
      )}
    </PageSection>
  );
}
