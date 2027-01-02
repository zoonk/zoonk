"use client";

import { sayAiChoiceAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { type seeAiChoice } from "@zoonk/core/schools/ai/family-no";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { type z } from "zod";

/** A family's yes or no to AI for one child, and what changes with it. */
export function AiChoice({
  choice: { isMine, isOther, isTranslated },
  name,
  personId,
}: {
  choice: z.output<typeof seeAiChoice.output>;
  name: string;
  personId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [saysNo, show] = useOptimistic(isMine);

  const without = t({
    description: "What a family's no to AI changes for their child at school.",
    message: "{name} does the same work without AI, and no device listens. It counts the same.",
    values: { name },
  });

  const translated = t("The school’s messages about {name} are no longer translated for you.", {
    name,
  });

  return (
    <PageSection>
      <PageSectionTitle>{t("Artificial intelligence")}</PageSectionTitle>
      <ListGroup>
        <SwitchSettingRow
          checked={!saysNo}
          description={
            <>
              {!saysNo && !isOther && `${t("If you turn it off:")} `}
              {without}
              {isTranslated && ` ${translated}`}
              {!saysNo && isOther && (
                <span className="mt-1 block">
                  {t("Off for now, because another adult in the family said no.")}
                </span>
              )}
            </>
          }
          disabled={pending}
          label={t({
            description: "A switch on a family's page. On, the school's AI may help this child.",
            message: "AI may help {name}",
            values: { name },
          })}
          leading={<SparklesIcon aria-hidden="true" />}
          onCheckedChange={(mayUse) =>
            change(() => sayAiChoiceAction({ mayUse, personId }), { show: () => show(!mayUse) })
          }
        />
      </ListGroup>
    </PageSection>
  );
}
