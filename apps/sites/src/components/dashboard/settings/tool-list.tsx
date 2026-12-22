import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { AIToolIcon, type AIToolKind } from "@zoonk/ui/components/ai-tool-icon";
import { getClaudeInstallUrl, getCursorInstallUrl } from "@zoonk/utils/company-ai-tools";
import { ExternalLinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment } from "react";

type Tool = { href: string; kind: AIToolKind; name: string };

function ToolName({ kind, name }: Pick<Tool, "kind" | "name">) {
  return (
    <>
      <ListRowIcon>
        <AIToolIcon className="size-4" kind={kind} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
    </>
  );
}

function OutsideTool({ href, kind, name }: Tool) {
  const t = useExtracted();

  return (
    <a className={LIST_ROW_INTERACTIVE_CLASS} href={href} rel="noreferrer" target="_blank">
      <ToolName kind={kind} name={name} />
      <ExternalLinkIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0 self-center"
      />
      <span className="sr-only">{t("Opens in a new tab")}</span>
    </a>
  );
}

function toOutside(tool: Tool) {
  return { kind: tool.kind, row: <OutsideTool {...tool} /> };
}

/**
 * Claude and Cursor open with everything filled in; the others need a step or two. One this person
 * already connected isn't offered again.
 */
export function ToolList({
  connected,
  mcpUrl,
}: {
  connected: readonly (AIToolKind | null)[];
  mcpUrl: string;
}) {
  const t = useExtracted();
  const base = "/dashboard/settings/ai-tools";

  const steps = (path: string, kind: AIToolKind, name: string) => ({
    kind,
    row: (
      <ListRowLink href={`${base}/${path}`}>
        <ToolName kind={kind} name={name} />
      </ListRowLink>
    ),
  });

  const offered = [
    steps("chatgpt", "chatgpt", "ChatGPT"),
    toOutside({ href: getClaudeInstallUrl(mcpUrl), kind: "claude", name: "Claude" }),
    steps("grok", "grok", "Grok"),
    toOutside({ href: getCursorInstallUrl(mcpUrl), kind: "cursor", name: "Cursor" }),
    steps("command-line", "commandLine", t("Command line")),
  ].filter(({ kind }) => !connected.includes(kind));

  if (offered.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Connect a tool")}</PageSectionTitle>
      <ListGroup>
        {offered.map(({ kind, row }) => (
          <Fragment key={kind}>{row}</Fragment>
        ))}
      </ListGroup>
    </PageSection>
  );
}
