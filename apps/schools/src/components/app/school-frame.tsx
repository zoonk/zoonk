import { canOpenSettings } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { Suspense } from "react";
import { SchoolSideAccount } from "./school-account";
import { SchoolIdentity } from "./school-identity";
import { SchoolSideNavigation, SchoolTabBar } from "./school-navigation";
import { SettingsSideLink } from "./settings-link";

async function Settings() {
  const current = await getCurrentSchool();
  return current && canOpenSettings(current.areas) && <SettingsSideLink />;
}

async function Navigation({ at }: { at: "side" | "tabs" }) {
  const [current, mine] = await Promise.all([getCurrentSchool(), getMySchools()]);
  const menu = { areas: current?.areas, isStudent: mine?.kind === "student" };
  return at === "side" ? <SchoolSideNavigation {...menu} /> : <SchoolTabBar {...menu} />;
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
        <Suspense fallback={<SchoolSideNavigation />}>
          <Navigation at="side" />
        </Suspense>
      }
      tabs={
        <Suspense fallback={null}>
          <Navigation at="tabs" />
        </Suspense>
      }
    >
      {children}
    </PlaceFrame>
  );
}
