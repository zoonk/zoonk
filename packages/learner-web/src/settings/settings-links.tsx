"use client";

import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatTimeOfDay } from "@zoonk/learn/_utils/time-format";
import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import {
  BellIcon,
  BrainIcon,
  LifeBuoyIcon,
  LightbulbIcon,
  LogOutIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  UserRoundIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type SitePlace, useLearnerSite } from "../components/learn/learner-site";
import { SectionNav, type SectionNavItem } from "../components/learn/section-nav";
import { usePathname } from "../i18n/navigation";
import { logout } from "../lib/logout";
import { getMenu } from "../lib/menu";

export type SettingsPagesShown = { plus: boolean; showLogout: boolean; showProfile: boolean };

type MenuKey = Parameters<typeof getMenu>[0];

type SettingsPage = SectionNavItem<string> & { menu: MenuKey };

function toPage(menu: MenuKey, label: string, url: string = getMenu(menu).url): SettingsPage {
  return { label, menu, url };
}

function useSettingsPages({
  showProfile,
  withProfile,
}: Pick<SettingsPagesShown, "showProfile"> & { withProfile: boolean }) {
  const t = useExtracted();
  const { places } = useLearnerSite();

  /** A page this site has nowhere to send someone for isn't listed. */
  const toPlace = (menu: SitePlace, label: string) => {
    const url = places[menu];
    return url !== undefined && toPage(menu, label, url);
  };

  const yours = [
    showProfile && withProfile && toPlace("profile", t("Profile")),
    toPage(
      "appearance",
      t({
        description:
          "[app-settings] A page inside Settings for the buddy, sounds and app language: use a word other than “Settings”.",
        message: "Preferences",
      }),
    ),
    toPage("reminders", t("Reminders")),
    toPlace("aboutYou", t("About you")),
    toPlace(
      "howYouLearn",
      t({
        description:
          "A page inside Settings with the learner's own sentences about how they learn.",
        message: "How you learn",
      }),
    ),
    toPlace("memory", t("Memory")),
    toPage(
      "privacy",
      t({
        description:
          "[privacy-settings] The page inside Settings for usage data, a copy of the learner's data and deleting the account; not the privacy policy.",
        id: "settingsPrivacy",
        message: "Privacy",
      }),
    ),
  ].filter((item) => item !== false);

  const plan = [
    toPlace("subscription", t("Subscription")),
    toPlace(
      "support",
      t({ description: "[support] The help area for contacting Zoonk.", message: "Help" }),
    ),
  ].filter((item) => item !== false);

  return { label: t("Settings"), plan, yours };
}

/** Someone without an account who opens Profile from a link still sees its tab, marked as the page they're on. */
export function SettingsNavLinks(shown: SettingsPagesShown) {
  const onProfile = usePathname() === getMenu("profile").url;
  const showProfile = shown.showProfile || onProfile;
  const { label, plan, yours } = useSettingsPages({ ...shown, showProfile, withProfile: true });
  const ownProfile = yours.some((item) => item.url === getMenu("profile").url);
  const first = getMenu(ownProfile ? "profile" : "appearance").url;

  return (
    <SectionNav
      hubCurrent={{ hub: getMenu("settings").url, url: first }}
      items={[...yours, ...plan]}
      label={label}
    />
  );
}

const ICONS: Partial<Record<MenuKey, React.ReactNode>> = {
  aboutYou: <UserRoundIcon />,
  appearance: <SlidersHorizontalIcon />,
  howYouLearn: <LightbulbIcon />,
  memory: <BrainIcon />,
  privacy: <ShieldIcon />,
  reminders: <BellIcon />,
  subscription: <SparklesIcon />,
  support: <LifeBuoyIcon />,
};

const LEADING_CLASS = "text-muted-foreground [&_svg]:size-4";

function SettingsGroup({ items }: { items: SettingsPage[] }) {
  return (
    <ListGroup>
      {items.map((item) => (
        <ListRowLink href={item.url} key={item.url}>
          <ListRowLeading aria-hidden="true" className={LEADING_CLASS}>
            {ICONS[item.menu]}
          </ListRowLeading>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{item.label}</ListRowTitle>
            </ListRowContent>
            {item.trail && <ListRowTrailing className="gap-2">{item.trail}</ListRowTrailing>}
          </ListRowBody>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}

function LogoutGroup() {
  const t = useExtracted();

  return (
    <ListGroup>
      <ListRowButton chevron={false} onClick={() => void logout()}>
        <ListRowLeading aria-hidden="true" className={LEADING_CLASS}>
          <LogOutIcon />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{t("Log out")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
    </ListGroup>
  );
}

type HubReminders = { on: boolean; time: string };

function RemindersValue({ reminders }: { reminders: HubReminders }) {
  const t = useExtracted();
  const formatTime = useFormatTimeOfDay();

  return reminders.on
    ? formatTime(reminders.time)
    : t({
        description:
          "[setting] Study reminders are off: the value beside the Reminders row in Settings",
        id: "remindersOff",
        message: "Off",
      });
}

/** How many of the About you questions have an answer, such as "4 of 10". */
function AboutYouValue({ answered, total }: { answered: number; total: number }) {
  const t = useExtracted();

  return t({
    description:
      "Beside the About you row in Settings: how many of its questions the learner answered, such as “4 of 10”.",
    message: "{answered} of {total}",
    values: { answered: String(answered), total: String(total) },
  });
}

export type SettingsHubValues = {
  aboutYou?: { answered: number; total: number } | null;
  buddy?: LearnBuddy | null;
  memory?: number | null;
  reminders?: HubReminders | null;
};

function useHubTrails({
  aboutYou,
  buddy,
  memory,
  reminders,
}: SettingsHubValues): Partial<Record<MenuKey, React.ReactNode>> {
  const t = useExtracted();

  return {
    aboutYou: aboutYou && aboutYou.total > 0 && <AboutYouValue {...aboutYou} />,
    appearance: buddy && <BuddyArt buddy={buddy} className="size-7" view="face" />,
    memory: memory ? (
      <>
        <span aria-hidden="true">{memory}</span>
        <span className="sr-only">
          {t("{count, plural, one {# saved} other {# saved}}", { count: memory })}
        </span>
      </>
    ) : null,
    reminders: reminders && <RemindersValue reminders={reminders} />,
  };
}

/** Each row with its mark and, where it has one, its value drawn: the buddy, a reminder time, a ring, a count. */
export function SettingsHubLists({
  values,
  ...shown
}: SettingsPagesShown & { values: SettingsHubValues }) {
  const t = useExtracted();
  const { label, plan, yours } = useSettingsPages({ ...shown, withProfile: false });
  const trails = useHubTrails(values);

  const valued = yours.map((item) => ({ ...item, trail: trails[item.menu] || undefined }));

  const plans = plan.map((item) =>
    item.menu === "subscription" && shown.plus
      ? {
          ...item,
          trail: t({
            description:
              "The plan's name beside Subscription in a menu, shown only to subscribers: the plan they have.",
            id: "subscriberPlanName",
            message: "Plus",
          }),
        }
      : item,
  );

  return (
    <nav aria-label={label} className="flex flex-col gap-6">
      <SettingsGroup items={valued} />
      {plans.length > 0 && <SettingsGroup items={plans} />}
      {shown.showLogout && <LogoutGroup />}
    </nav>
  );
}
