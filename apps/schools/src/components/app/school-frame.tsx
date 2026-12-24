import { canOpenSettings } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { Suspense } from "react";
import { SchoolSideAccount } from "./school-account";
import { SchoolIdentity } from "./school-identity";
import { type SchoolMenu, SchoolSideNavigation, SchoolTabBar } from "./school-navigation";
import { SettingsSideLink } from "./settings-link";

async function Settings() {
  const current = await getCurrentSchool();
  return current && canOpenSettings(current.areas) && <SettingsSideLink />;
}

const TODAY_ALONE: SchoolMenu = { people: false };

async function Navigation({ at }: { at: "side" | "tabs" }) {
  const current = await getCurrentSchool();
  // A teacher finds their own students in their classes.
  const menu = { people: current?.areas.people === "change" };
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
