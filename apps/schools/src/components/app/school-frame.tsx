import { canOpenSettings } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { getAlarms } from "@zoonk/core/schools/absences/get-absences";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { Suspense } from "react";
import { AlarmBar } from "../absences/alarm-bar";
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
  const hasFamily = mine?.schools.some(({ isFamily }) => isFamily) ?? false;

  const menu = {
    areas: current?.areas,
    hasMessages:
      hasFamily || (current?.school.keepsRecords && current.areas.messages !== undefined),
    // A town's own place has no classes: what it sees is in each of its schools.
    hasResults: current?.areas.results !== undefined && current.school.kind !== "network",
    isStudent: mine?.kind === "student",
  };

  return at === "side" ? <SchoolSideNavigation {...menu} /> : <SchoolTabBar {...menu} />;
}

/** Every school this person answers for, whichever one their menu shows: a missing child can't wait for a tab. */
async function Alarms() {
  const mine = await getMySchools();

  if (mine?.kind !== "adult") {
    return null;
  }

  const answers = await Promise.all(
    mine.schools.map(async ({ id }) => ({ answer: await getAlarms({ schoolId: id }), id })),
  );

  return answers.map(({ answer, id }) =>
    answer.status === "ready" ? (
      <AlarmBar first={answer.data.alarms} key={id} schoolId={id} />
    ) : null,
  );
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
      <Suspense fallback={null}>
        <Alarms />
      </Suspense>
      {children}
    </PlaceFrame>
  );
}
