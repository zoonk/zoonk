import { getCurrentSchool } from "@/lib/current-school";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { Suspense } from "react";
import { SchoolSideAccount } from "./school-account";
import { SchoolIdentity } from "./school-identity";
import { type SchoolMenu, SchoolSideNavigation, SchoolTabBar } from "./school-navigation";
import { SettingsSideLink } from "./settings-link";

async function Settings() {
  const current = await getCurrentSchool();
  return current?.areas.settings === "change" && <SettingsSideLink />;
}

const TODAY_ALONE: SchoolMenu = { people: false, subjects: false };

async function Navigation({ at }: { at: "side" | "tabs" }) {
  const [current, mine] = await Promise.all([getCurrentSchool(), getMySchools()]);

  // A teacher finds their own students in their classes.
  const menu = { people: current?.areas.people === "change", subjects: mine?.kind === "student" };

  return at === "side" ? <SchoolSideNavigation menu={menu} /> : <SchoolTabBar menu={menu} />;
}

export function SchoolFrame({ children }: { children: React.ReactNode }) {
  return (
    <PlaceFrame
      account={<SchoolSideAccount />}
      foot={
        <Suspense fallback={null}>
          <Settings />
        </Suspense>
      }
      identity={<SchoolIdentity />}
      navigation={
        <Suspense fallback={<SchoolSideNavigation menu={TODAY_ALONE} />}>
          <Navigation at="side" />
        </Suspense>
      }
      tabs={
        <Suspense fallback={<SchoolTabBar menu={TODAY_ALONE} />}>
          <Navigation at="tabs" />
        </Suspense>
      }
    >
      {children}
    </PlaceFrame>
  );
}
