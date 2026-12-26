"use client";

import { AskedGroups, type Ticked, toTicked } from "@/components/give/asked-groups";
import { type LawGroup, PickLawGroups } from "@/components/give/pick-law-group";
import { useStayOnEscape } from "@/components/steps/use-stay-on-escape";
import { useChange } from "@/components/use-change";
import { recordTaughtAction } from "@/lib/actions/proof-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { chunk } from "@zoonk/utils/chunk";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { AfterRoom } from "./after-room";
import { type Photo, PhotoField } from "./photo-field";
import { type Person, type Room, WhoWasThere } from "./who-was-there";

const MAX_PLACE = 120;
const MAX_TEACHER = 200;
/** The most people one save takes. */
const MAX_ROOM = 200;

type AskedProps = React.ComponentProps<typeof AskedGroups>;
type AfterProps = React.ComponentProps<typeof AfterRoom>;

function TaughtFields({
  onChange,
  today,
  value: { at, by, day },
}: {
  onChange: (changed: Partial<{ at: string; by: string; day: string }>) => void;
  today: string;
  value: { at: string; by: string; day: string };
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <div className="grid gap-5 sm:grid-cols-3">
      <Field>
        <FieldLabel htmlFor={`${id}-day`}>
          {t({ description: "Label over the day a training happened.", message: "Day" })}
        </FieldLabel>
        <Input
          id={`${id}-day`}
          max={today}
          onChange={(event) => onChange({ day: event.target.value })}
          type="date"
          value={day}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-at`}>
          {t({
            description: "Label of a field: the room or address where a training happened.",
            message: "Taught at",
          })}
        </FieldLabel>
        <Input
          id={`${id}-at`}
          maxLength={MAX_PLACE}
          onChange={(event) => onChange({ at: event.target.value })}
          value={at}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-by`}>
          {t({
            description: "Label of a field: the person who taught a training in a room.",
            message: "Taught by",
          })}
        </FieldLabel>
        <Input
          id={`${id}-by`}
          maxLength={MAX_TEACHER}
          onChange={(event) => onChange({ by: event.target.value })}
          value={by}
        />
      </Field>
    </div>
  );
}

/** The first thing still missing, from the top of the page down, for a button nobody can press yet. Null: nothing. */
function useMissing({
  at,
  by,
  day,
  hasGroups,
  people,
}: {
  at: string;
  by: string;
  day: string;
  hasGroups: boolean;
  people: number;
}): string | null {
  const t = useExtracted();

  if (!day) {
    return t({
      description: "In a button nobody can press yet: the day of a training is missing.",
      message: "Pick the day",
    });
  }

  if (!at.trim()) {
    return t({
      description: "In a button nobody can press yet: the place of a training is missing.",
      message: "Say where it was",
    });
  }

  if (!by.trim()) {
    return t({
      description: "In a button nobody can press yet: who taught a training is missing.",
      message: "Say who taught it",
    });
  }

  if (!hasGroups) {
    return t({
      description:
        "In a button nobody can press yet: nobody picked which of the people a law names a training was for.",
      message: "Pick who it was for",
    });
  }

  return people === 0
    ? t({
        description: "In a button nobody can press yet: nobody is marked as in a training.",
        message: "Pick who was there",
      })
    : null;
}

function RecordButton({
  busy,
  count,
  missing,
  onClick,
}: {
  busy: boolean;
  count: number;
  missing: string | null;
  onClick: () => void;
}) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={busy} disabled={missing !== null} onClick={onClick}>
          {missing ??
            t({
              description: "A button. Records a training that a person taught in a room.",
              message: "{count, plural, one {Record # person} other {Record # people}}",
              values: { count },
            })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

export function RecordTaught({
  asked,
  back,
  company,
  due,
  groups,
  lawGroups,
  people,
  saidGroups,
  selfId,
  title,
  today,
  trainingId,
}: {
  /** What its law asks of them and no list tells, such as who is under 18. */
  asked: AskedProps["asked"];
  back: string;
  company: string;
  /** Whoever the class is for, as the page it was opened from said. */
  due: readonly string[];
  groups: readonly Room[];
  /** The kinds of people its law names. None for a course of the company's own. */
  lawGroups: readonly LawGroup[];
  people: readonly Person[];
  saidGroups: AskedProps["said"];
  /** Whoever is recording, when somebody else has to record theirs. */
  selfId: string | null;
  title: string;
  today: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [taught, setTaught] = useState({ at: "", by: "", day: today });
  const [pickedGroups, setPickedGroups] = useState(lawGroups.slice(0, 1).map(({ id }) => id));
  const [added, setAdded] = useState<readonly Person[]>([]);
  const [here, setHere] = useState<ReadonlySet<string>>(new Set(due));
  const [ticked, setTicked] = useState<Ticked>({});
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [after, setAfter] = useState<Pick<AfterProps, "began" | "left" | "people"> | null>(null);
  const listed = [...people, ...added];
  // Only whoever is on the list now: somebody recorded a moment ago has left it.
  const there = listed.filter(({ id }) => here.has(id));
  const { at, by, day } = taught;
  useStayOnEscape(!after && (at !== "" || by !== "" || here.size > 0 || photo !== null));

  const missing = useMissing({
    ...taught,
    hasGroups: lawGroups.length === 0 || pickedGroups.length > 0,
    people: there.length,
  });

  /** A big class is saved in parts. Whoever is saved leaves the list, so pressing again records nobody twice. */
  const saveAll = async () => {
    const began: string[] = [];
    const left: AfterProps["left"][number][] = [];

    for (const part of chunk(there, MAX_ROOM)) {
      const ids = new Set(part.map(({ id }) => id));

      // oxlint-disable-next-line no-await-in-loop -- Two parts at once would wait for each other's people.
      const saved = await recordTaughtAction({
        company,
        input: {
          at: at.trim(),
          by: by.trim(),
          day,
          lawGroups: lawGroups.length > 1 ? pickedGroups : [],
          personIds: [...ids],
          sheet: photo?.url,
          ticked: toTicked(ticked),
          trainingId,
        },
      });

      if (saved.status !== "ready") {
        return saved;
      }

      began.push(...saved.data.began);
      left.push(...saved.data.left);
      setAdded((others) => others.filter(({ id }) => !ids.has(id)));
      setHere((others) => new Set([...others].filter((id) => !ids.has(id))));
    }

    return { data: { began, left }, status: "ready" as const };
  };

  const record = () =>
    change(saveAll, {
      onReady: ({ began, left }) => {
        if (began.length + left.length > 0) {
          setAfter({ began, left, people: there });
        } else {
          router.push(back);
        }
      },
      refusals: {
        notYet: t({
          description: "Somebody recorded a training with a day in the future.",
          message: "That day hasn’t come yet.",
        }),
        notYourself: t({
          description: "Whoever leads a team recorded their own training.",
          message: "Somebody else has to record yours.",
        }),
      },
    });

  if (after) {
    return (
      <AfterRoom
        {...after}
        back={back}
        company={company}
        title={title}
        today={new Date(today)}
        trainingId={trainingId}
      />
    );
  }

  return (
    <>
      <TaughtFields
        onChange={(changed) => setTaught({ ...taught, ...changed })}
        today={today}
        value={taught}
      />
      <PickLawGroups groups={lawGroups} onPick={setPickedGroups} picked={pickedGroups} />
      <WhoWasThere
        company={company}
        groups={groups}
        here={here}
        onAdd={(others) =>
          setAdded([
            ...added,
            ...others.filter((other) => listed.every(({ id }) => id !== other.id)),
          ])
        }
        onChange={setHere}
        people={listed}
        selfId={selfId}
      />
      <AskedGroups
        asked={asked}
        company={company}
        onChange={setTicked}
        people={there}
        said={saidGroups}
        ticked={ticked}
      />
      <PhotoField company={company} onChange={setPhoto} photo={photo} whose="company">
        {t({
          description: "A button. Takes a photo of the paper that people in a training signed.",
          message: "Photo of the signed sheet",
        })}
      </PhotoField>
      <RecordButton busy={pending} count={there.length} missing={missing} onClick={record} />
    </>
  );
}
