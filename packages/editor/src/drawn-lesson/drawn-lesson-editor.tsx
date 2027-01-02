"use client";

import {
  type DrawnAnswer,
  type DrawnEditsInput,
} from "@zoonk/core/brands/courses/drawn-edits-contract";
import {
  type BrandLessonDetail,
  type DrawnDetail,
  type LessonScreen,
} from "@zoonk/core/brands/courses/get-brand-lesson";
import { type DrawnLine } from "@zoonk/core/library/drawings/drawn-lines";
import { canGoWithout } from "@zoonk/core/library/drawings/what-can-go";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { Trash2Icon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { usePublish } from "../changes/use-publish";
import { useLessonActions } from "../lesson/lesson-actions";
import { LessonHistory } from "../lesson/lesson-history";
import { findAskedPlace, useAskedScreen } from "../lesson/screen-address";
import { type DrawnDraft, NO_DRAFT, toEdits, toggleDropped } from "./drawn-draft";
import { DrawnScreen } from "./drawn-screen";
import { DrawnStrip } from "./drawn-strip";
import { readKeptDrawnDraft, useDrawnDraft } from "./use-drawn-draft";
import { listPictureWords, listPictures, readDrawn } from "./words-on-picture";

type Publish = (edits: DrawnEditsInput) => Promise<DrawnAnswer>;

/** Publishing makes the lesson again, which takes a second or two. What the ruler finds is told where it is. */
function useDrawnPublish({
  detail: { version },
  lessonId,
  publish: send,
  written: { clear, draft },
}: {
  detail: DrawnDetail;
  lessonId: string;
  publish: Publish;
  written: ReturnType<typeof useDrawnDraft>;
}) {
  const t = useExtracted();
  const actions = useLessonActions();
  const { publish, publishing } = usePublish(actions);
  const [tooLong, setTooLong] = useState<readonly string[]>([]);

  return {
    publish: () =>
      publish({
        message: t("The lesson is updated"),
        onPublished: clear,
        save: async (keyOf) => {
          const edits = { ...toEdits(draft), lessonId, version };
          const answer = await send({ ...edits, requestKey: keyOf(edits) });

          setTooLong(answer.status === "tooLong" ? answer.words : []);

          return answer.status === "tooLong" || answer.status === "numberLeft"
            ? { status: "told" }
            : answer;
        },
      }),
    publishing,
    /** Words typed for the picture that don't fit where they stand. */
    tooLong: Object.values(draft.onPicture).filter((words) => tooLong.includes(words)),
  };
}

function Drop({
  disabled,
  isDropped,
  isNeeded,
  isPractice,
  onToggle,
}: {
  disabled: boolean;
  isDropped: boolean;
  /** So much went already that this one has to stay. */
  isNeeded: boolean;
  isPractice: boolean;
  onToggle: () => void;
}) {
  const t = useExtracted();

  if (isNeeded) {
    return (
      <p className="text-muted-foreground text-sm">
        {isPractice
          ? t({
              description:
                "In place of “Take it out”, once somebody took every other practice out of a lesson.",
              message: "The last practice stays.",
            })
          : t({
              description:
                "In place of “Take it out”, once somebody took so many screens out that the lesson can't go without this one.",
              message: "The lesson needs this one.",
            })}
      </p>
    );
  }

  return (
    <Button disabled={disabled} onClick={onToggle} size="sm" variant="outline">
      {isDropped ? <Undo2Icon aria-hidden="true" /> : <Trash2Icon aria-hidden="true" />}
      {isDropped
        ? t({
            description: "Brings back a screen somebody took out of a lesson.",
            message: "Put it back",
          })
        : t({
            description: "[screen] Takes a screen out of a lesson.",
            id: "takeScreenOut",
            message: "Take it out",
          })}
    </Button>
  );
}

function usePlaces({
  detail,
  lesson,
  written: { draft, problems },
}: {
  detail: DrawnDetail;
  lesson: BrandLessonDetail;
  written: ReturnType<typeof useDrawnDraft>;
}) {
  const t = useExtracted();

  const toName = (lines: readonly DrawnLine[], number: number) => {
    const line =
      lines.find(({ role }) => role === "title") ?? lines.find(({ role }) => role === "question");

    const words = withoutBold((line && (draft.said[line.at]?.text ?? line.text)) ?? "");

    return words
      ? t("Screen {number}: {words}", { number: String(number), words })
      : t("Screen {number}", { number: String(number) });
  };

  const isWrongOn = (screen: LessonScreen | undefined) =>
    listPictures(screen ? readDrawn(screen.content) : null)
      .flatMap((seen) => listPictureWords(detail.drawing, seen))
      .some(({ text }) => problems.has(text.trim()));

  const screens = detail.screens.map(({ drop, lines }, index) => ({
    drop,
    hasProblem: lines.some(({ at }) => problems.has(at)) || isWrongOn(lesson.screens[index]),
    isDropped: drop !== undefined && draft.dropped.includes(drop),
    lines,
    name: toName(lines, index + 1),
    screen: lesson.screens[index],
  }));

  return [
    ...screens,
    {
      drop: undefined,
      hasProblem: detail.map.some(({ at }) => problems.has(at)),
      isDropped: false,
      lines: detail.map,
      name: t({
        description: "The last screen of a lesson: a map of what it taught.",
        message: "What it taught",
      }),
      screen: undefined,
    },
  ];
}

function Editor({
  canEdit: mayEdit,
  detail,
  lesson,
  publish: send,
  started,
}: {
  canEdit: boolean;
  detail: DrawnDetail;
  lesson: BrandLessonDetail;
  publish: Publish;
  started: DrawnDraft;
}) {
  const t = useExtracted();
  const actions = useLessonActions();
  const top = useRef<HTMLDivElement>(null);
  const asked = useAskedScreen();
  const [current, setCurrent] = useState(() => findAskedPlace(asked, lesson.screens));
  const written = useDrawnDraft({ detail, lessonId: lesson.id, started });
  const { clear, draft, isChanged, lost, problems, update } = written;
  const { dropped } = draft;

  const { publish, publishing, tooLong } = useDrawnPublish({
    detail,
    lessonId: lesson.id,
    publish: send,
    written,
  });

  const places = usePlaces({ detail, lesson, written });
  const place = places[Math.min(current, places.length - 1)];
  const canEdit = mayEdit && !publishing;

  const go = (index: number) => {
    setCurrent(index);
    top.current?.scrollIntoView({ block: "nearest" });
  };

  const press = () => {
    const wrong = places.findIndex(({ hasProblem }) => hasProblem);

    if (wrong !== -1) {
      go(wrong);
    } else if (problems.size === 0) {
      publish();
    }
  };

  if (!place) {
    return null;
  }

  const { drop, isDropped, lines, screen } = place;

  return (
    <>
      <div className="flex scroll-mt-28 flex-col gap-8" ref={top}>
        {lost > 0 && !publishing && (
          <p className="text-sm" role="status">
            {t({
              description:
                "Over a lesson somebody was changing, after somebody else published a change to it: theirs had no place left. {count} is how many of theirs.",
              message:
                "{count, plural, one {The lesson changed, so one of your changes is gone.} other {The lesson changed, so # of your changes are gone.}}",
              values: { count: lost },
            })}
          </p>
        )}
        <DrawnStrip current={places.indexOf(place)} detail={detail} onPick={go} places={places} />
        <section aria-label={place.name} className="flex flex-col gap-8" key={screen?.id ?? "map"}>
          <div inert={isDropped} className={isDropped ? "opacity-40" : undefined}>
            <DrawnScreen
              canEdit={canEdit && !isDropped}
              detail={detail}
              language={lesson.language}
              lines={lines}
              screen={screen}
              written={written}
            />
          </div>
          {tooLong.length > 0 && (
            <p className="text-destructive-text text-sm" role="alert">
              {t({
                description:
                  "Somebody changed words on a lesson's picture. {words} is what they typed, which is longer than its place there.",
                message: "“{words}” doesn’t fit on the picture. Say it in fewer words.",
                values: { words: tooLong[0] ?? "" },
              })}
            </p>
          )}
          {mayEdit && drop && (
            <div>
              <Drop
                disabled={publishing}
                isDropped={isDropped}
                isNeeded={!isDropped && !canGoWithout(detail.needs, [...dropped, drop])}
                isPractice={drop.startsWith("practice")}
                onToggle={() => update((now) => toggleDropped(now, drop))}
              />
            </div>
          )}
        </section>
        <LessonHistory actions={actions} canUndo={canEdit} history={lesson.history} />
      </div>
      <BottomBar>
        <BottomBarActions>
          {isChanged && mayEdit && !publishing && (
            <Button onClick={clear} variant="outline">
              {t({ description: "Throws away edits that aren't live yet.", message: "Discard" })}
            </Button>
          )}
          {isChanged && mayEdit ? (
            <EnterButton busy={publishing} onClick={press}>
              {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
            </EnterButton>
          ) : (
            <EnterButton
              disabled={place === places.at(-1)}
              onClick={() => go(places.indexOf(place) + 1)}
            >
              {t({
                description: "[navigation-action] Goes to a list's next page.",
                message: "Next",
              })}
            </EnterButton>
          )}
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

/**
 * A lesson on a drawing, one screen at a time as people see it. Its words are changed where they stand, under the
 * picture and on it, and one press puts all of them live.
 */
export function DrawnLessonEditor({
  canEdit,
  detail,
  isMounted,
  lesson,
  publish,
}: {
  canEdit: boolean;
  detail: DrawnDetail;
  /** Once it's in the browser, which has what this device kept. */
  isMounted: boolean;
  lesson: BrandLessonDetail;
  publish: Publish;
}) {
  const kept = isMounted && canEdit ? readKeptDrawnDraft(lesson.id) : null;

  return (
    <Editor
      canEdit={canEdit}
      detail={detail}
      key={isMounted ? "browser" : "server"}
      lesson={lesson}
      publish={publish}
      started={kept ?? NO_DRAFT}
    />
  );
}
