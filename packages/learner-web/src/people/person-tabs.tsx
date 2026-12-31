import { ProfileTabs } from "../profile/profile-tabs";
import { type PersonTab, getPersonTabPath } from "./person-tab-list";
import { usePersonTabNames } from "./use-person-tab-names";

/** `counts` says how many a tab holds, where nobody would think to look. */
export function PersonTabs({
  counts,
  home,
  name,
  tabs,
}: {
  counts?: Partial<Record<PersonTab, number>>;
  home: string;
  name: string;
  tabs: readonly PersonTab[];
}) {
  const names = usePersonTabNames();

  // One alone leads nowhere else.
  return (
    tabs.length > 1 && (
      <ProfileTabs
        label={name}
        tabs={tabs.map((tab) => {
          const path = getPersonTabPath({ tab, tabs });

          return {
            count: counts?.[tab],
            href: `${home}${path}`,
            label: names[tab],
            segment: path ? tab : null,
          };
        })}
      />
    )
  );
}
