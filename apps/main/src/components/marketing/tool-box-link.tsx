import { type getFeatureHref } from "@/lib/public/marketing-pages";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { TOOL_WORDS_PARAM } from "@zoonk/utils/typed-words-params";

/** A tool's box as the door to it: the whole box opens the tool's page with its words already in the real box. */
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
    <Link
      className="st-box-link st-card"
      href={`${href}?${TOOL_WORDS_PARAM}=${encodeURIComponent(words)}`}
    >
      <span className="st-box-link-words">
        <b>{lead}</b> {words}
      </span>
      <span className="st-button">{action}</span>
    </Link>
  );
}
