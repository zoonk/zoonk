"use client";

import { SIDE_COLUMN_CLASS } from "@/components/side-column";
import { type seeSituationPage } from "@zoonk/core/practice/situations";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { OtherPerson } from "./practice-parts";
import { PracticePrice } from "./practice-price";
import { openSituationAction, saveSituationAction } from "./situation-actions";
import { type Field, Fields, Secret, StillHave } from "./situation-fields";
import { SituationTest } from "./situation-test";
import { usePracticeAction } from "./use-practice-action";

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
  const { name } = page.person;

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

  return { about, goals, name, secrets };
}

function markChanged(fields: readonly Field[], inUse: readonly Field[]): Field[] {
  return fields.map((field, index) => {
    const now = inUse[index]?.words;
    return now === field.words ? field : { ...field, now };
  });
}

/** The other person on one page. Every line is plain words that change how they behave. */
export function SituationEditor({ company, situation }: { company: string; situation: Situation }) {
  const t = useExtracted();
  const [editing, setEditing] = useState<Field | null>(null);
  const save = usePracticeAction();
  const showFailed = useChangeSaveFailed();
  const { channels, costs, id, inUse, isOpen, isTested, page } = situation;
  const { about, goals, secrets } = useFields(page);
  const now = useFields(inUse ?? page);
  const situationId = id;

  const threeLines = t({
    description:
      "Under “What good looks like”: how to write its three lines. “They” is whoever practices.",
    message: "Three things you could hear them do, one on each line",
  });

  const savePage = async (next: { channels?: Situation["channels"]; page?: Page }) => {
    const failed = await saveSituationAction({
      channels: next.channels ?? channels,
      company,
      page: next.page ?? page,
      situationId,
    });

    return failed === null;
  };

  return (
    <div className={cn(SIDE_COLUMN_CLASS, "items-start")}>
      <div className="flex min-w-0 flex-col gap-8">
        <OtherPerson
          name={page.person.name}
          relation={[page.person.age, page.person.about].filter(Boolean).join(", ")}
        />
        <Fields fields={markChanged(about, now.about)} onEdit={setEditing} />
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
      </div>

      <aside className="bg-muted flex flex-col gap-6 rounded-2xl p-6">
        <section className="flex flex-col gap-3">
          <span className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">{goals.label}</h2>
            <Button
              aria-label={t("Change: {what}", { what: goals.label })}
              edge="end"
              icon={<PencilIcon aria-hidden="true" />}
              onClick={() => setEditing(goals)}
              size="icon-sm"
              variant="ghost"
            />
          </span>
          {page.goals.map((goal) => (
            <span className="flex items-center gap-3 text-sm" key={goal}>
              <StatusMark status="todo" />
              {goal}
            </span>
          ))}
          {now.goals.words !== goals.words && (
            <dl>
              <dt className="sr-only">{goals.label}</dt>
              <StillHave words={now.goals.words} />
            </dl>
          )}
        </section>
        <SituationTest
          company={company}
          isTested={isTested}
          key={JSON.stringify(page)}
          onDrop={inUse ? () => savePage({ page: inUse }) : undefined}
          situationId={situationId}
          test={situation.test}
        />
        <section className="flex flex-col">
          <SwitchSettingRow
            checked={!channels.includes("phone")}
            disabled={save.isBusy}
            label={t({
              description: "A switch: this conversation can't be practiced by phone.",
              message: "Only by chat",
            })}
            onCheckedChange={(isChatOnly) =>
              save.run(async () => {
                const isSaved = await savePage({
                  channels: isChatOnly ? ["chat"] : ["phone", "chat"],
                });

                return isSaved ? null : { isFailed: true };
              })
            }
          />
          <SwitchSettingRow
            checked={isOpen}
            disabled={save.isBusy || !(isTested || inUse || isOpen)}
            label={t({
              description:
                "A switch: anybody at the company may practice this conversation without being given it.",
              message: "Anybody can practice it",
            })}
            onCheckedChange={(next) =>
              save.run(() => openSituationAction({ company, isOpen: next, situationId }))
            }
          />
          <p className="text-muted-foreground pt-3 text-sm">
            <PracticePrice {...costs} callsOn={costs.callsOn && channels.includes("phone")} />
          </p>
        </section>
      </aside>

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

            const isSaved = await savePage({ page: changed });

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
