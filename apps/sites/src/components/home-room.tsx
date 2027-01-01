import { CompanyPageRoom, PrivatePageBar } from "@zoonk/ui/patterns/company-page/company-page";
import { CompanyLook } from "./company-look";
import { ReadingWebsite } from "./setup/reading-website";

/**
 * A company's page before anything about it is known. Only a private link's visitor sees the bar,
 * and whoever just typed their website sees it being read instead.
 */
export function HomeRoom() {
  return (
    <>
      <div className="in-data-[private-page=setup]:hidden">
        <CompanyLook>
          <CompanyPageRoom
            bar={
              <PrivatePageBar
                aria-hidden="true"
                className="hidden in-data-[private-page=made]:flex"
              />
            }
          />
        </CompanyLook>
      </div>
      <div className="hidden in-data-[private-page=setup]:block">
        <ReadingWebsite />
      </div>
    </>
  );
}
