import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceIdentity, PlaceIdentitySkeleton } from "@zoonk/learn/shell/place-identity";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

/** Who this place belongs to: ours, until the person is in a school. */
async function CurrentSchool() {
  const [t, mine] = await Promise.all([getExtracted(), getMySchools()]);
  const school = mine?.current;

  return school ? (
    <PlaceIdentity
      href="/today"
      mark={
        <CompanyMark
          className="size-7"
          color={school.color}
          logo={school.crestUrl}
          name={school.name}
        />
      }
      name={school.name}
    />
  ) : (
    <PlaceIdentity
      href="/today"
      mark={<SiteLogo className="size-7" />}
      name={t({
        description: "The product's name. Zoonk is the company's name and stays as it is.",
        message: "Zoonk for Schools",
      })}
    />
  );
}

export function SchoolIdentity() {
  return (
    <Suspense fallback={<PlaceIdentitySkeleton />}>
      <CurrentSchool />
    </Suspense>
  );
}
