import { canOpenSettings } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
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

async function SideNavigation() {
  const current = await getCurrentSchool();
  return <SchoolSideNavigation areas={current?.areas} />;
}

async function TabBar() {
  const current = await getCurrentSchool();
  return <SchoolTabBar areas={current?.areas} />;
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
          <SideNavigation />
        </Suspense>
      }
      tabs={
        <Suspense fallback={null}>
          <TabBar />
        </Suspense>
      }
    >
      {children}
    </PlaceFrame>
  );
}
