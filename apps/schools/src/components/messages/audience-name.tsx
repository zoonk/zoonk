import { type MessageAudience } from "@zoonk/core/schools/messages/message-audience";
import { useExtracted } from "next-intl";

/** "All of 7B", "15 families in 7B", or everyone. */
export function AudienceName({
  audience: { className, count, isAll },
}: {
  audience: MessageAudience;
}) {
  const t = useExtracted();

  if (!className) {
    return t({
      description: "A message went to every family of the school.",
      message: "Whole school",
    });
  }

  return isAll
    ? t({
        description: "A message went to every family of one class, such as 7B.",
        message: "All of {name}",
        values: { name: className },
      })
    : t({
        description: "A message went to the families of some students of one class, such as 7B.",
        message: "{count, plural, one {# family in {name}} other {# families in {name}}}",
        values: { count, name: className },
      });
}
