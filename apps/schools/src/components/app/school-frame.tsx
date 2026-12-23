import { getCurrentSchool, hasSettings } from "@/lib/current-school";
import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { Suspense } from "react";
import { SchoolSideAccount } from "./school-account";
import { SchoolIdentity } from "./school-identity";
import { SchoolSideNavigation, SchoolTabBar } from "./school-navigation";
import { SettingsSideLink } from "./settings-link";

async function Settings() {
  const current = await getCurrentSchool();
  return hasSettings(current?.areas) && <SettingsSideLink />;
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
      navigation={<SchoolSideNavigation />}
      tabs={<SchoolTabBar />}
    >
      {children}
    </PlaceFrame>
  );
}
