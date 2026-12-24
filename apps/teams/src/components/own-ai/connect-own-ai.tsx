"use client";

import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { AIToolIcon } from "@zoonk/ui/components/ai-tool-icon";
import { Button } from "@zoonk/ui/components/button";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { getClaudeInstallUrl } from "@zoonk/utils/company-ai-tools";
import { ExternalLinkIcon, PlugIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const CLAUDE = "Claude";

/** The two ways to connect an AI: Claude's own page, and the address every other one asks for. */
export function ConnectOwnAi() {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();

  return (
    <ListGroup>
      <a
        className={LIST_ROW_INTERACTIVE_CLASS}
        href={getClaudeInstallUrl(MCP_URL)}
        rel="noreferrer"
        target="_blank"
      >
        <ListRowIcon>
          <AIToolIcon className="size-4" kind="claude" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{CLAUDE}</ListRowTitle>
        </ListRowContent>
        <ExternalLinkIcon
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0 self-center"
        />
        <span className="sr-only">{t("Opens in a new tab")}</span>
      </a>
      <ListRow className="items-center">
        <ListRowIcon>
          <PlugIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("ChatGPT, Grok, Muse and others")}</ListRowTitle>
          <ListRowDescription>
            {t({
              description:
                "How to connect an AI: its settings for connections ask for an address, which the button beside this copies.",
              message: "Add a connector with this address",
            })}
          </ListRowDescription>
        </ListRowContent>
        <Button
          aria-label={
            isCopied
              ? undefined
              : t({
                  description:
                    "A button. Copies the address somebody adds to an AI, such as ChatGPT, to connect it to their company.",
                  message: "Copy the address",
                })
          }
          onClick={() => void copy(MCP_URL)}
          size="sm"
          variant="outline"
        >
          {isCopied ? t("Copied") : t("Copy")}
        </Button>
      </ListRow>
    </ListGroup>
  );
}
