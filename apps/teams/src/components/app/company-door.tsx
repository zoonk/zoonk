import { getMyCompany } from "@/lib/my-company";
import { notFound } from "next/navigation";
import { RememberCompany } from "./remember-company";

/**
 * Beside a company's pages, so none of them waits for it: whoever isn't signed in gets `unauthorized.tsx` in place of
 * all of it, and anybody else who doesn't work there the answer of a company that doesn't exist. Until then the
 * frame has no name in it, and each page's own read checks again.
 */
export async function CompanyDoor({ params }: { params: Promise<{ company: string }> }) {
  const company = await getMyCompany(params);
  return company ? <RememberCompany address={company.address} /> : notFound();
}
