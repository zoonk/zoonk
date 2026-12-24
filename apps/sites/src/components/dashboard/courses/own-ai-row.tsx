import {
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { BotIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The other way to a new course, for whoever already works with an AI. */
export function OwnAIRow() {
  const t = useExtracted();

  return (
    <ListRowLink href="/dashboard/courses/new/your-ai">
      <ListRowIcon>
        <BotIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description:
              "On a company's New course page, under the box that has Zoonk write one. Opens what to ask their own AI, such as Claude.",
            message: "Have your own AI write it",
          })}
        </ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}
