"use client";

import { CompanyProvider, type OpenedCompany } from "@/components/app/company-context";
import { CompanyIdentity } from "@/components/app/company-identity";
import { useCompanyPlaces } from "@/components/app/company-places";
import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { type PlaceId } from "@/lib/places";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { LearnerClockProvider } from "@zoonk/learn/_utils/learner-clock";
import { LearnShell, LearnShellContent, LearnShellMain } from "@zoonk/learn/shell/learn-shell";
import { PlaceBarAccount } from "@zoonk/learn/shell/place-account";
import { PlaceTabBar } from "@zoonk/learn/shell/place-navigation";
import { PlaceChildPage, PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { type ComponentProps, type ComponentType, type ReactNode } from "react";
import { type Company, FINCH_HOME, type Person } from "./team-people";

/** The day it is in every picture: a Tuesday. */
export const TODAY = "2027-01-05";

/** The same day for what reads a clock, so a picture taken any day says the same. */
const CLOCK = Promise.resolve({ now: Date.parse(TODAY), timeZone: "UTC" });

/** Part of an address nothing in a picture opens. */
export const ADDRESS = "demo";

/** An id the app's own rows ask for. */
export function toId(number: number): string {
  return `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
}

const ignore = () => null;

/** React reads a promise marked as fulfilled at once. It would start the page over for one that's new at each render. */
function openAlready(value: OpenedCompany): Promise<OpenedCompany> {
  return Object.assign(Promise.resolve(value), { status: "fulfilled", value });
}

function TeamTabs({ at, name }: { at: PlaceId; name: string }) {
  const mine = useCompanyPlaces();

  if (!mine) {
    return null;
  }

  const places = mine.settings ? [...mine.places, mine.settings] : mine.places;
  const place = places.find(({ href }) => href.endsWith(at === "today" ? ADDRESS : `/${at}`));

  return <PlaceTabBar label={name} pathname={place?.href ?? null} places={places} />;
}

type FrameProps = {
  /** The place whose tab is marked. */
  at: PlaceId;
  children: ReactNode;
  company?: Company;
  person: Person;
};

/** The app's own frame, for whoever is signed in at a made-up company. */
function TeamFrame({ at, children, company = FINCH_HOME, person: { name, role } }: FrameProps) {
  const current = {
    ...company,
    address: ADDRESS,
    hasReadNotice: true,
    id: toId(0),
    isClosed: false,
    language: null,
    leads: role === "leads",
    logo: null,
    personName: name,
    role: role === "leads" ? ("learns" as const) : role,
  };

  const opening = openAlready({
    company: {
      account: { email: "", image: null, name },
      companies: [current],
      current,
      ownZoonkUrl: "#",
      waiting: [],
    },
    status: "open",
  });

  return (
    <DemoLearnProvider>
      <CompanyProvider opening={opening}>
        <LearnerClockProvider clock={CLOCK}>
          <LearnShell className="overflow-x-clip">
            <LearnShellContent>
              <LearnShellMain>{children}</LearnShellMain>
              <TeamTabs at={at} name={company.name} />
            </LearnShellContent>
          </LearnShell>
        </LearnerClockProvider>
      </CompanyProvider>
    </DemoLearnProvider>
  );
}

/** One of the pages the tabs lead to. */
export function TeamPage({
  action,
  children,
  title,
  ...frame
}: FrameProps & Pick<ComponentProps<typeof PlaceRootPage>, "action" | "title">) {
  return (
    <TeamFrame {...frame}>
      <PlaceRootPage
        account={<PlaceBarAccount onLogout={ignore} person={{ email: "", ...frame.person }} />}
        action={action}
        identity={<CompanyIdentity />}
        title={title}
      >
        {children}
      </PlaceRootPage>
    </TeamFrame>
  );
}

/** A page opened from another one, whose name is its way back. */
export function TeamChildPage({
  actions,
  back,
  bar,
  children,
  subtitle,
  title,
  ...frame
}: FrameProps &
  Pick<ComponentProps<typeof PlaceChildPage>, "actions" | "bar" | "subtitle" | "title"> & {
    back: string;
  }) {
  return (
    <TeamFrame {...frame}>
      <PlaceChildPage
        actions={actions}
        back={{ href: "#", label: back }}
        bar={bar}
        subtitle={subtitle}
        title={title}
      >
        {children}
      </PlaceChildPage>
    </TeamFrame>
  );
}

/** One of the kit's rows, for a list the app reads from its server. */
export function Row({
  children,
  end,
  icon: Icon,
  lead,
  mark,
  opens = false,
  sub,
}: {
  children: ReactNode;
  end?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  /** In the icon's place. */
  lead?: ReactNode;
  /** At the row's end, after its words. */
  mark?: ReactNode;
  /** It leads somewhere, so it ends in a chevron. */
  opens?: boolean;
  sub?: ReactNode;
}) {
  const content = (
    <>
      {lead}
      {Icon && (
        <ListRowIcon>
          <Icon aria-hidden="true" />
        </ListRowIcon>
      )}
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
        {sub && <ListRowDescription>{sub}</ListRowDescription>}
      </ListRowContent>
      {end !== undefined && <ListRowTrailing>{end}</ListRowTrailing>}
      {mark}
    </>
  );

  return opens ? (
    <ListRowLink href="#">{content}</ListRowLink>
  ) : (
    <ListRow className="items-center">{content}</ListRow>
  );
}
