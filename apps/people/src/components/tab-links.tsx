import { getTabTitles } from "@/lib/tab-titles";
import { type Tab, type TabName } from "@/lib/tabs";
import { TAB_CLASS } from "@zoonk/ui/components/tab-class";
import { PageLink } from "./page-link";

export async function TabLinks({
  className,
  current,
  name,
  tabs,
}: {
  className?: string;
  current: TabName | null;
  name: string;
  tabs: readonly Tab[];
}) {
  const titles = await getTabTitles();

  // One alone leads nowhere else.
  if (tabs.length < 2) {
    return null;
  }

  return (
    <nav aria-label={name} className={className}>
      <ul className="flex gap-0.5">
        {tabs.map((tab) => (
          <li key={tab.name}>
            <PageLink
              aria-current={tab.name === current ? "page" : undefined}
              className={TAB_CLASS}
              href={tab.href}
            >
              {titles[tab.name]}
            </PageLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
