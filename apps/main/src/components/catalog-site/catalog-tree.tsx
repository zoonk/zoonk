import { TreeLines } from "@/components/marketing/tree-lines";
import { Link } from "@/i18n/navigation";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { type ComponentProps, type ReactNode } from "react";

type LinkHref = ComponentProps<typeof Link>["href"];

/**
 * A node of the tree: its small line over its words, and where it goes. `href` opens a page,
 * `anchor` moves down this page, neither leaves it as words (a step that happens after the press).
 * A subject's own page leaves `kind` out, since every course there would repeat the subject.
 */
export type CatalogTreeNode = {
  anchor?: string;
  href?: LinkHref;
  id: string;
  kind?: string;
  words: string;
};

function NodeWords({ node }: { node: CatalogTreeNode }) {
  return (
    <>
      {node.kind && <span className="st-tree-kind st-trim">{node.kind}</span>}
      <span className="st-tree-words st-trim">{node.words}</span>
    </>
  );
}

function TreeNode({ node, on }: { node: CatalogTreeNode; on: boolean }) {
  if (node.href) {
    return (
      <Link className="st-tree-t" data-on={on || undefined} href={node.href}>
        <NodeWords node={node} />
      </Link>
    );
  }

  if (node.anchor) {
    return (
      <a className="st-tree-t" data-on={on || undefined} href={`#${node.anchor}`}>
        <NodeWords node={node} />
      </a>
    );
  }

  return (
    <span className="st-tree-t" data-on={on || undefined}>
      <NodeWords node={node} />
    </span>
  );
}

/**
 * The hairlines under a catalog page's box, running to what a visitor can open from there without
 * an account: courses on Explore, a course's first lessons, a chapter's lessons. The node at `active`
 * is cobalt, with the stronger route to it. Under 64rem it turns on its side, a rail with a node per
 * row. `note` sits on the stem, as under every box on the site.
 */
export function CatalogTree({
  active,
  label,
  nodes,
  note,
  noteId,
}: {
  active: number | null;
  label: string;
  nodes: readonly CatalogTreeNode[];
  note?: ReactNode;
  noteId?: string;
}) {
  const style: CSSPropertiesWithVariables = {
    "--tree-n": String(nodes.length),
    "--tree-on": String(active ?? 0),
  };

  return (
    <div
      className="st-tree st-ctree"
      data-active={active === null ? undefined : true}
      style={style}
    >
      <TreeLines active={active} count={nodes.length} />

      {note && (
        <p className="st-note st-tree-note" id={noteId}>
          {note}
        </p>
      )}

      <div aria-label={label} className="st-tree-row" role="group">
        {nodes.map((node, index) => (
          <TreeNode key={node.id} node={node} on={index === active} />
        ))}
      </div>
    </div>
  );
}
