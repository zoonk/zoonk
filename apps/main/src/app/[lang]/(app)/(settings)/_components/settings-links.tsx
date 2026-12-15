"use client";

import { SectionNav, type SectionNavItem } from "@/components/learn/section-nav";
import { usePathname } from "@/i18n/navigation";
import { logout } from "@/lib/logout";
import { getMenu } from "@/lib/menu";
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
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { useFormatTimeOfDay } from "@zoonk/learn/_utils/time-format";
import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { SwitchMark } from "@zoonk/ui/components/switch";
import {
  BellIcon,
  BrainIcon,
  LifeBuoyIcon,
  LogOutIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  UserRoundIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

export type SettingsPagesShown = { plus: boolean; showLogout: boolean; showProfile: boolean };

type SettingsPage = SectionNavItem<string>;

function toPage(
  key: Parameters<typeof getMenu>[0],
  label: string,
  trail?: React.ReactNode,
): SettingsPage {
  return { label, trail, url: getMenu(key).url };
}

function useSettingsPages({
  showProfile,
  withProfile,
}: Pick<SettingsPagesShown, "showProfile"> & { withProfile: boolean }) {
  const t = useExtracted();

  const yours = [
    showProfile && withProfile && toPage("profile", t("Profile")),
    toPage(
      "appearance",
      t({
        description:
          "[app-settings] A page inside Settings for the buddy, sounds and app language: use a word other than “Settings”.",
        message: "Preferences",
      }),
    ),
    toPage("reminders", t("Reminders")),
    toPage("aboutYou", t("About you")),
    toPage("memory", t("Memory")),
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
    toPage("subscription", t("Subscription")),
    toPage(
      "support",
      t({ description: "[support] The help area for contacting Zoonk.", message: "Help" }),
    ),
  ];

  return { label: t("Settings"), plan, yours };
}

/** Someone without an account who opens Profile from a link still sees its tab, marked as the page they're on. */
export function SettingsNavLinks(shown: SettingsPagesShown) {
  const onProfile = usePathname() === getMenu("profile").url;
  const showProfile = shown.showProfile || onProfile;
  const { label, plan, yours } = useSettingsPages({ ...shown, showProfile, withProfile: true });
  const first = getMenu(showProfile ? "profile" : "appearance").url;

  return (
    <SectionNav
      hubCurrent={{ hub: getMenu("settings").url, url: first }}
      items={[...yours, ...plan]}
      label={label}
    />
  );
}

const ICONS: Partial<Record<string, React.ReactNode>> = {
  [getMenu("aboutYou").url]: <UserRoundIcon />,
  [getMenu("appearance").url]: <SlidersHorizontalIcon />,
  [getMenu("memory").url]: <BrainIcon />,
  [getMenu("privacy").url]: <ShieldIcon />,
  [getMenu("reminders").url]: <BellIcon />,
  [getMenu("subscription").url]: <SparklesIcon />,
  [getMenu("support").url]: <LifeBuoyIcon />,
};

const LEADING_CLASS = "text-muted-foreground [&_svg]:size-4";

function SettingsGroup({ items }: { items: SettingsPage[] }) {
  return (
    <ListGroup>
      {items.map((item) => (
        <ListRowLink href={item.url} key={item.url}>
          <ListRowLeading aria-hidden="true" className={LEADING_CLASS}>
            {ICONS[item.url]}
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

/** On, its time beside the switch drawn on; off, the switch drawn off. The row opens Reminders. */
function RemindersValue({ reminders }: { reminders: HubReminders }) {
  const t = useExtracted();
  const formatTime = useFormatTimeOfDay();

  return (
    <>
      {reminders.on && <span>{formatTime(reminders.time)}</span>}
      <span className="sr-only">
        {reminders.on
          ? null
          : t({
              description:
                "Study reminders are off: the value beside the Reminders row in Settings",
              id: "remindersOff",
              message: "Off",
            })}
      </span>
      <SwitchMark checked={reminders.on} />
    </>
  );
}

/** How many of the About you questions have an answer, as a ring and "4 of 10". */
function AboutYouValue({ answered, total }: { answered: number; total: number }) {
  const t = useExtracted();

  return (
    <>
      <ProgressRing className="text-success size-4" share={answered / total} />
      <span>
        {t({
          description:
            "Beside the About you row in Settings: how many of its questions the learner answered, such as “4 of 10”.",
          message: "{answered} of {total}",
          values: { answered: String(answered), total: String(total) },
        })}
      </span>
    </>
  );
}

export type SettingsHubValues = {
  aboutYou?: { answered: number; total: number } | null;
  buddy?: LearnBuddy | null;
  memory?: number | null;
  reminders?: HubReminders | null;
};

function getHubTrails({
  aboutYou,
  buddy,
  memory,
  reminders,
}: SettingsHubValues): Partial<Record<string, React.ReactNode>> {
  return {
    [getMenu("aboutYou").url]: aboutYou && aboutYou.total > 0 && <AboutYouValue {...aboutYou} />,
    [getMenu("appearance").url]: buddy && <BuddyArt buddy={buddy} className="size-7" view="face" />,
    [getMenu("memory").url]: memory ? <span>{memory}</span> : null,
    [getMenu("reminders").url]: reminders && <RemindersValue reminders={reminders} />,
  };
}

/** Each row with its mark and, where it has one, its value drawn: the buddy, the switch, a ring, a count. */
export function SettingsHubLists({
  values,
  ...shown
}: SettingsPagesShown & { values: SettingsHubValues }) {
  const t = useExtracted();
  const { label, plan, yours } = useSettingsPages({ ...shown, withProfile: false });
  const trails = getHubTrails(values);
  const subscriptionUrl = getMenu("subscription").url;

  const valued = yours.map((item) => ({ ...item, trail: trails[item.url] || undefined }));

  const plans = plan.map((item) =>
    item.url === subscriptionUrl && shown.plus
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
      <SettingsGroup items={plans} />
      {shown.showLogout && <LogoutGroup />}
    </nav>
  );
}
