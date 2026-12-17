import { StartFreeNote } from "@/components/public/start-free-note";
import { Link } from "@/i18n/navigation";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { getExtracted } from "next-intl/server";
import { INDEX_NOTE_ID } from "./index-hero";
import { type MenuGroup } from "./marketing-menu-data";
import { TreeLines } from "./tree-lines";

/** The page's table of contents, hanging from the box: four groups, every feature by name. */
export async function FeatureTree({ groups }: { groups: MenuGroup[] }) {
  const t = await getExtracted("marketing");
  const style: CSSPropertiesWithVariables = { "--tree-n": String(groups.length), "--tree-on": "0" };

  return (
    <div className="st-tree" style={style}>
      <TreeLines active={null} count={groups.length} />
      <p className="st-note st-tree-note" id={INDEX_NOTE_ID}>
        <StartFreeNote />
      </p>
      <nav aria-label={t("Features")} className="st-tree-row" data-groups>
        {groups.map((group) => (
          <div className="st-tree-t" key={group.id}>
            <a className="st-tree-group" href={`#group-${group.id}`}>
              {group.title}
            </a>
            {group.rows.map((row) => (
              <Link className="st-tree-link" href={row.href} key={row.href}>
                {row.name}
              </Link>
            ))}
          </div>
        ))}
      </nav>
    </div>
  );
}
