"use client";

import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { AIToolIcon } from "@zoonk/ui/components/ai-tool-icon";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { getClaudeInstallUrl } from "@zoonk/utils/company-ai-tools";
import { ExternalLinkIcon, PlugIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const CLAUDE = "Claude";

export function ConnectOwnAi() {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();

  const copyAddress = async () => {
    if (!(await copy(MCP_URL))) {
      showErrorToast(t("We couldn’t copy the link."));
      return;
    }

    showSuccessToast(
      t({
        description:
          "Said as somebody copies the address that connects an AI, such as ChatGPT, to their company: what to do with it there.",
        message: "Add a connector with it in your AI",
      }),
    );
  };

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
          onClick={() => void copyAddress()}
          size="sm"
          variant="outline"
        >
          {isCopied ? t("Copied") : t("Copy")}
        </Button>
      </ListRow>
    </ListGroup>
  );
}
