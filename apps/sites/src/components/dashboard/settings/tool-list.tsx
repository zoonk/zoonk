import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { AIToolIcon, type AIToolKind } from "@zoonk/ui/components/ai-tool-icon";
import { getClaudeInstallUrl } from "@zoonk/utils/company-ai-tools";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { OutsideToolRow } from "./outside-tool-row";

/**
 * Claude opens with everything filled in; the others need a step or two. One this person already
 * connected isn't offered again.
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
        <ListRowIcon>
          <AIToolIcon className="size-4" kind={kind} />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    ),
  });

  const offered = [
    steps("chatgpt", "chatgpt", "ChatGPT"),
    {
      kind: "claude" as const,
      row: (
        <OutsideToolRow
          href={getClaudeInstallUrl(mcpUrl)}
          icon={<AIToolIcon className="size-4" kind="claude" />}
          name="Claude"
        />
      ),
    },
    steps("grok", "grok", "Grok"),
    steps("muse", "muse", "Muse"),
    steps("antigravity", "antigravity", "Antigravity"),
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
