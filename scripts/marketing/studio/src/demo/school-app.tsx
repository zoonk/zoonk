"use client";

import { type SchoolMenu, useSchoolPlaces } from "@/components/app/school-navigation";
import { SchoolProviders } from "@/components/app/school-providers";
import { canSearch } from "@/lib/can-open";
import { PlaceBarAccount } from "@zoonk/learn/shell/place-account";
import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { PlaceIdentity } from "@zoonk/learn/shell/place-identity";
import { PlaceTabBar } from "@zoonk/learn/shell/place-navigation";
import { PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { type ReactNode } from "react";
import { useCast } from "./school-data";
import { Crest, SCHOOLS } from "./school-frame";

export type Who = "family" | "principal" | "student" | "teacher" | "town";

const MENUS: Record<Who, SchoolMenu> = {
  family: { hasMessages: true },
  principal: {
    areas: { classes: "change", people: "change", teaching: "change" },
    hasMessages: true,
    hasResults: true,
  },
  student: { isStudent: true },
  teacher: { areas: { classes: "change", teaching: "change" }, hasMessages: true },
  town: { hasResults: true },
};

/** The schools app's own frame on a phone. What's inside is that app's own screen, with a made-up school. */
export function SchoolApp({
  at,
  children,
  who = "teacher",
}: {
  /** The tab that's open. */
  at: string;
  children: ReactNode;
  who?: Who;
}) {
  const places = useSchoolPlaces({ ...MENUS[who], hasLessons: true });

  return (
    <SchoolProviders>
      <PlaceFrame
        account={null}
        identity={null}
        navigation={null}
        tabs={
          <PlaceTabBar
            label=""
            onSearch={canSearch(MENUS[who]) ? openCommandPalette : undefined}
            pathname={at}
            places={places}
          />
        }
      >
        {children}
      </PlaceFrame>
    </SchoolProviders>
  );
}

/** A page the menu lists, under whose school it is and who's looking. */
export function SchoolRoot({
  person,
  ...page
}: Omit<React.ComponentProps<typeof PlaceRootPage>, "account" | "identity"> & {
  person: Pick<React.ComponentProps<typeof PlaceBarAccount>["person"], "buddy" | "name">;
}) {
  const { school } = useCast();

  return (
    <PlaceRootPage
      account={<PlaceBarAccount onLogout={() => null} person={{ email: null, ...person }} />}
      identity={
        <PlaceIdentity href="#" mark={<Crest school={school} />} name={SCHOOLS[school].name} />
      }
      {...page}
    />
  );
}
