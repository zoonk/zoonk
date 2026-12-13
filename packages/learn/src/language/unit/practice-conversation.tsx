"use client";

import { type LanguageUnitView } from "@zoonk/core/view-models/language/language-view-contract";
import { PauseIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindDot } from "../../_components/kind-tile";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";

export function PracticeConversation({
  conversation,
  href,
}: {
  conversation: LanguageUnitView["conversation"];
  href: string;
}) {
  const t = useExtracted();

  const { character } = conversation;

  if (conversation.paused) {
    return (
      <ListRow>
        <ListRowLeading>
          <KindDot kind="conversation" />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle className="text-muted-foreground">
            {t("Practice a conversation")}
          </ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          <PauseIcon aria-hidden="true" className="size-3.5 fill-current" />
          {t({
            description:
              "[status] On a row whose calls can't start right now because calls are paused",
            message: "Paused",
          })}
        </ListRowTrailing>
      </ListRow>
    );
  }

  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <KindDot kind="conversation" />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{t("Practice a conversation")}</ListRowTitle>
        {character && (
          <ListRowDescription>
            {t("with {name} · {role}", { name: character.name, role: character.role })}
          </ListRowDescription>
        )}
      </ListRowContent>
    </ListRowLink>
  );
}
