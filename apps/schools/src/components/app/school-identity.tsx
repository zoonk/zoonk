import { getChildSchools } from "@/lib/child-schools";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { getWords } from "@zoonk/core/schools/places/place-words";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceIdentity, PlaceIdentitySkeleton } from "@zoonk/learn/shell/place-identity";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { SchoolMenu } from "./school-menu";

/** Who this place belongs to: ours, until the person is in a school. */
async function CurrentSchool() {
  const [t, language, mine, childSchools] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getMySchools(),
    getChildSchools(),
  ]);

  const school = mine?.current;

  if (!school) {
    return (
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

  const hasAccount = mine.kind === "adult";

  if (!hasAccount && mine.schools.length < 2) {
    return (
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
    );
  }

  return (
    <SchoolMenu
      childSchools={Object.fromEntries(
        Object.entries(childSchools).map(([childId, { color, crestUrl, id, name }]) => [
          childId,
          { color, crestUrl, id, name },
        ]),
      )}
      current={{ color: school.color, crestUrl: school.crestUrl, id: school.id, name: school.name }}
      hasAccount={hasAccount}
      isTown={school.kind === "network"}
      schools={mine.schools.map(({ color, crestUrl, id, isFamily, name, place, roles }) => ({
        color,
        crestUrl,
        family: isFamily
          ? getWords({ language, place: findPlace({ code: place }) }).guardian
          : null,
        id,
        name,
        roles,
      }))}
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
