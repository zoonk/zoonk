"use client";

import { SchoolCards } from "@/components/town/school-cards";
import { TownCovers } from "@/components/town/town-covers";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceBarAccount } from "@zoonk/learn/shell/place-account";
import { PlaceIdentity } from "@zoonk/learn/shell/place-identity";
import { PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { SchoolApp } from "./school-app";
import { TODAY, toId } from "./school-data";

const AT_NINE = `${TODAY}T09:00:00.000Z`;
/** Past on any day the picture is taken, since the page goes by the real clock. */
const LONG_AGO = "2026-03-11T08:00:00.000Z";

/** Made up. A town that reads Portuguese has schools named there. */
const TOWNS = {
  elsewhere: {
    caller: "Ana Duarte",
    name: "Cedar Valley Schools",
    office: "Rosa Teixeira",
    schools: [
      "Adinkra Hill School",
      "Brook Lane School",
      "Maple Street School",
      "Riverbend School",
    ],
  },
  pt: {
    caller: "Célia Prado",
    name: "Serra Clara",
    office: "Nair Bastos",
    schools: ["Escola Boa Vista", "Escola Ipê Amarelo", "Escola Monte Alto", "Escola Rio Manso"],
  },
};

const LOOKS = [
  { color: "#7f1d3a", here: { here: 231, of: 240 }, students: 240 },
  { color: "#0f766e", here: { here: 164, of: 171 }, students: 171 },
  { color: "#5b21b6", here: null, students: 198 },
  { color: "#1d4ed8", here: { here: 357, of: 372 }, students: 372 },
];

/** The school that took no attendance. */
const LATE_ID = toId(2);
/** Nobody's. */
const PHONE = "555-0142";

/** A town's office in the morning: who came, school by school, and the one school to call. */
export function TownToday() {
  const t = useExtracted("schoolDemo");
  const { caller, name, office, schools } = TOWNS[useAppLocale() === "pt" ? "pt" : "elsewhere"];

  const shown = LOOKS.map(({ here, ...look }, index) => ({
    ...look,
    crestUrl: null,
    here,
    id: toId(index),
    lateAt: here ? null : LONG_AGO,
    name: schools[index] ?? "",
    start: "ready" as const,
    testToGive: null,
  }));

  return (
    <SchoolApp at="/today" who="town">
      <PlaceRootPage
        account={<PlaceBarAccount onLogout={() => null} person={{ email: null, name: office }} />}
        identity={
          <PlaceIdentity
            href="#"
            mark={<CompanyMark className="size-7" color="#b45309" name={name} />}
            name={name}
          />
        }
        hidesTitleOnPhone
        title={t("Today")}
      >
        <div className="flex flex-col gap-10">
          <TownCovers
            asOf={AT_NINE}
            leaderOf={{ [LATE_ID]: { name: caller, phone: PHONE, phoneShown: PHONE } }}
            schools={shown}
            tests={null}
            uninvitedIds={[]}
          />
          <SchoolCards schools={shown} />
        </div>
      </PlaceRootPage>
    </SchoolApp>
  );
}
