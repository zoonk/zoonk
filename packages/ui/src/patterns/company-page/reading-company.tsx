import { Skeleton } from "@zoonk/ui/components/skeleton";
import { StepFrame } from "@zoonk/ui/components/step-frame";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";
import { CompanyCardRoom } from "./company-card";

const PRODUCTS = ["w-20", "w-28", "w-24", "w-32", "w-20"];

/** The room of what the company sells, under its name. */
function ProductsRoom() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      <Skeleton className="h-4 w-28 rounded-sm" />
      <div className="flex flex-wrap gap-2">
        {PRODUCTS.map((width, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- A fixed list that never changes.
          <Skeleton className={cn("h-9 rounded-lg", width)} key={index} />
        ))}
      </div>
    </div>
  );
}

/**
 * A company's website being read, in the shape of what it becomes: who we think the company is. The
 * site where someone types the address and the one that shows the answer both draw it, so the browser
 * goes from one to the other with nothing moving.
 */
export function ReadingCompany({
  notice,
  title,
  website,
}: {
  /** What stopped it, when something did. */
  notice?: ReactNode;
  title: ReactNode;
  /** Like `acme.com`; nothing while it isn't known whose page this is. */
  website?: string;
}) {
  return (
    <StepFrame aria-busy={!notice} title={title}>
      <CompanyCardRoom waiting={!notice} website={website} />
      {notice || <ProductsRoom />}
    </StepFrame>
  );
}
