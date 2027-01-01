"use client";

import { SettleCard } from "@/components/look/settle-card";
import { useChange } from "@/components/use-change";
import { dropChangesAction, publishChangesAction } from "@/lib/actions/training-actions";
import { getLessonTryPath } from "@/lib/training-paths";
import { type seeCourseChanges } from "@zoonk/core/teams/trainings/see-course-changes";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { useCourseRefusals } from "../use-refusals";

export type Changes = z.output<typeof seeCourseChanges.output>;

const MAX_NEWS = 400;

function toNews(changes: Changes["changes"]): string {
  return changes
    .flatMap(({ earlier, now }) => (earlier && now ? [now] : []))
    .join(" ")
    .slice(0, MAX_NEWS);
}

/** New versions of lessons people have. They keep what they have until somebody read these and said yes. */
export function SettleUpdate({
  changes: { changes, took, waiting },
  company,
  trainingId,
}: {
  changes: Changes;
  company: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const publishing = useChange();
  const dropping = useChange();
  const [isTelling, setIsTelling] = useState(false);
  const unread = waiting.find(({ isRead, writing }) => !isRead && writing === "written");
  const willTell = took !== null && took > 0;

  const publish = (news: string | null) => publishChangesAction(company, { news, trainingId });

  const label = willTell
    ? t({
        description: "Brings a course up to date and tells whoever took it.",
        message:
          "{count, plural, one {Update it and tell # person} other {Update it and tell # people}}",
        values: { count: took },
      })
    : t({ description: "Brings a course up to date.", message: "Update it" });

  return (
    <SettleCard
      line={t({
        description: "Under how many lessons of a course were written again.",
        message: "People keep the ones they have until you say yes.",
      })}
      title={t({
        description: "Lessons of a course people have were written again and wait for a yes.",
        message:
          "{count, plural, one {# lesson was written again.} other {# lessons were written again.}}",
        values: { count: waiting.length },
      })}
    >
      <Button
        busy={dropping.pending}
        disabled={publishing.pending}
        onClick={() =>
          dropping.change(() => dropChangesAction(company, { trainingId }), { refusals })
        }
        size="lg"
        variant="outline"
      >
        {t({
          description: "Throws away new versions of lessons, so a course stays as it is.",
          message: "Leave it as it was",
        })}
      </Button>
      {unread ? (
        <EnterLink href={getLessonTryPath({ company, lessonId: unread.id, trainingId })} size="lg">
          {t({
            description: "A button. Opens the first lesson of a new course nobody read yet.",
            message: "Read “{title}”",
            values: { title: unread.title },
          })}
        </EnterLink>
      ) : (
        <EnterButton
          busy={publishing.pending}
          disabled={dropping.pending}
          onClick={() =>
            willTell ? setIsTelling(true) : publishing.change(() => publish(null), { refusals })
          }
          size="lg"
        >
          {label}
        </EnterButton>
      )}
      {isTelling && (
        <EditTextDialog
          draft={toNews(changes)}
          label={t({
            description:
              "Over what people who already took a course are told about what changed in it.",
            message: "Whoever took it gets this, not the whole course",
          })}
          maxLength={MAX_NEWS}
          multiline
          onClose={() => setIsTelling(false)}
          onSave={(news) => publishing.save(() => publish(news), { refusals })}
          saveLabel={label}
          title={t({
            description: "Title of a sheet with what people are told about a change in a course.",
            message: "What changed",
          })}
          value=""
        />
      )}
    </SettleCard>
  );
}
