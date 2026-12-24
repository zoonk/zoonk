import { CompanyPageRoom, PrivatePageBar } from "@zoonk/ui/patterns/company-page/company-page";

/** A company's page before anything about it is known; only a private link's visitor sees the bar. */
export function HomeRoom() {
  return (
    <CompanyPageRoom
      bar={<PrivatePageBar aria-hidden="true" className="hidden in-data-private-page:flex" />}
    />
  );
}
