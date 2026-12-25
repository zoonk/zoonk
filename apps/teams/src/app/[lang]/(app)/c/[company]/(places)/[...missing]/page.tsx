import { missing } from "@/lib/ready-or-missing";
import { Suspense } from "react";

async function Missing() {
  return missing();
}

/** An address no page has. The proxy, which names the language for `global-not-found.tsx`, skips a company's pages. */
export default function MissingPage() {
  return (
    <Suspense>
      <Missing />
    </Suspense>
  );
}
