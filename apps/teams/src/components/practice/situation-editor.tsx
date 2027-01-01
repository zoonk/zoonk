"use client";

import { type seeSituationPage } from "@zoonk/core/practice/situations";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { saveSituationAction } from "./situation-actions";
import { type Field, Fields, Secret } from "./situation-fields";

type Situation = z.output<typeof seeSituationPage.output>;
type Page = Situation["page"];

const MAX_CHARACTERS = 600;

function toLines(words: string): string[] {
  return words
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function useFields(page: Page) {
  const t = useExtracted();

  const about: Field[] = [
    {
      change: (story) => ({ ...page, story }),
      label: t({
        description:
          "[story-label] Over the story of a situation people practice, such as a sofa that arrived torn.",
        id: "situationStory",
        message: "What happened",
      }),
      words: page.story,
    },
    {
      change: (offer) => ({ ...page, offer }),
      label: t("What your people can offer"),
      words: page.offer,
    },
    { change: (wants) => ({ ...page, wants }), label: t("What they want"), words: page.wants },
    {
      change: (words) => ({ ...page, worse: toLines(words) }),
      label: t("What makes it worse"),
      words: page.worse.join("\n"),
    },
    {
      change: (opening) => ({ ...page, opening }),
      label: t({
        description: "Label over the opening line of the person somebody practices with.",
        message: "The first thing they say",
      }),
      words: page.opening,
    },
  ];

  const secrets = page.secrets.map((secret, index): Field[] => {
    const withSecret = (changed: Partial<typeof secret>): Page => ({
      ...page,
      secrets: page.secrets.map((other, at) => (at === index ? { ...other, ...changed } : other)),
    });

    return [
      {
        change: (hides) => withSecret({ hides }),
        label: t({
          description: "Label over a secret of the person somebody practices with.",
          message: "They won’t say it unless somebody asks",
        }),
        words: secret.hides,
      },
      {
        change: (limit) => withSecret({ limit }),
        label: t({
          description:
            "Label over the least the person somebody practices with accepts, such as a day or an amount.",
          message: "The least they’ll accept",
        }),
        words: secret.limit,
      },
    ];
  });

  const goals: Field = {
    change: (words) => {
      const lines = toLines(words);
      return lines.length === page.goals.length ? { ...page, goals: lines } : null;
    },
    label: t({
      description: "Title over three things whoever practices should do.",
      message: "What good looks like",
    }),
    words: page.goals.join("\n"),
  };

  return { about, goals, secrets };
}

function markChanged(fields: readonly Field[], inUse: readonly Field[]): Field[] {
  return fields.map((field, index) => {
    const now = inUse[index]?.words;
    return now === field.words ? field : { ...field, now };
  });
}

export function SituationEditor({ company, situation }: { company: string; situation: Situation }) {
  const t = useExtracted();
  const [editing, setEditing] = useState<Field | null>(null);
  const showFailed = useChangeSaveFailed();
  const { channels, id: situationId, inUse, page } = situation;
  const { about, goals, secrets } = useFields(page);
  const now = useFields(inUse ?? page);

  const threeLines = t({
    description:
      "Under “What good looks like”: how to write its three lines. “They” is whoever practices.",
    message: "Three things you could hear them do, one on each line",
  });

  const savePage = async (changed: Page) =>
    (await saveSituationAction({ channels, company, page: changed, situationId })) === null;

  return (
    <div className="flex flex-col gap-8">
      <Fields
        fields={markChanged([...about, goals], [...now.about, now.goals])}
        onEdit={setEditing}
      />
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Title over the secrets of the person somebody practices with. Each practice uses another one.",
            message: "A different secret each time",
          })}
        </PageSectionTitle>
        <ListGroup>
          {secrets.map((fields, index) => (
            <Secret
              fields={markChanged(fields, now.secrets[index] ?? [])}
              // oxlint-disable-next-line react/no-array-index-key -- A page's secrets never move.
              key={index}
              onEdit={setEditing}
            />
          ))}
        </ListGroup>
      </PageSection>
      {editing && (
        <EditTextDialog
          description={editing.label === goals.label ? threeLines : undefined}
          label={editing.label}
          maxLength={MAX_CHARACTERS}
          multiline
          onClose={() => setEditing(null)}
          onSave={async (words) => {
            const changed = editing.change(words);

            if (!changed) {
              showErrorToast(threeLines);
              return false;
            }

            const isSaved = await savePage(changed);

            if (!isSaved) {
              showFailed();
            }

            return isSaved;
          }}
          title={editing.label}
          value={editing.words}
        />
      )}
    </div>
  );
}
