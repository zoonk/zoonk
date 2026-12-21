import { Link } from "@/i18n/navigation";
import { type getFeatureHref } from "@/lib/public/marketing-pages";

/** A tool's box as the door to it: the whole box opens the tool's page, whose real box takes words. */
export function ToolBoxLink({
  action,
  href,
  lead,
  words,
}: {
  action: string;
  href: ReturnType<typeof getFeatureHref>;
  lead: string;
  words: string;
}) {
  return (
    <Link className="st-box-link st-card" href={href}>
      <span className="st-box-link-words">
        <b>{lead}</b> {words}
      </span>
      <span className="st-button">{action}</span>
    </Link>
  );
}
