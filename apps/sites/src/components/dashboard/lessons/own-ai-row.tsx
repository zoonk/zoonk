import {
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { BotIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The other way to a new lesson, for whoever already works with an AI. */
export function OwnAIRow() {
  const t = useExtracted();

  return (
    <ListRowLink href="/dashboard/lessons/new/your-ai">
      <ListRowIcon>
        <BotIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description:
              "Title of the page with a request to paste into your own AI, such as Claude, so it makes a new lesson. “Ask” is asking it to do something, never asking it a question.",
            message: "Ask your own AI",
          })}
        </ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}
