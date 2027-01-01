"use client";

import { asksNumberedPicture } from "@zoonk/core/lesson-player/picture-policy";
import { type LessonPicture } from "@zoonk/core/lesson-player/playable-lesson";
import {
  DRAWN_PICTURE_SIZE,
  PICTURE_BOX_CLASS,
  pictureBoxStyle,
} from "@zoonk/learn/_components/picture-box";
import { MediaPending } from "@zoonk/ui/components/media-pending";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { cn } from "@zoonk/ui/lib/utils";
import { ImageIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  Activity,
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type PicturesState,
  getImageRequest,
  getLostNumberedScreens,
  getPendingKeys,
  getWaitingKeys,
  pictureKey,
} from "../_utils/lesson-pictures";
import { getRingName } from "../_utils/ring-name";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import {
  type LessonPlayerAdapters,
  type PlayableLibraryStep,
  type PlayableStepImage,
} from "../lesson-player-types";
import { type LessonPictureFrame, LessonStepImage, PICTURE_FRAME_CLASS } from "./lesson-step-image";
import { ProductPicture, UpcomingProductPicture } from "./product-picture";

const POLL_MS = 4000;

const LessonPicturesContext = createContext<PicturesState>({ drawn: {}, pending: [] });

function toDrawn(pictures: readonly LessonPicture[]): Record<string, PlayableStepImage> {
  return Object.fromEntries(
    pictures.map((picture) => [pictureKey(picture.stepId, picture.optionId), picture.image]),
  );
}

function toStepIds(keys: readonly string[]): string[] {
  return [...new Set(keys.map((key) => key.split(":")[0] ?? key))];
}

export function LessonPicturesProvider({
  children,
  getLessonPictures,
  onPicturesLost,
  steps,
}: {
  children: React.ReactNode;
  getLessonPictures: LessonPlayerAdapters["getLessonPictures"];
  onPicturesLost: (stepIds: string[]) => void;
  steps: readonly PlayableLibraryStep[];
}) {
  const pendingKey = getPendingKeys(steps).join(",");
  // A lesson with every picture ready never reads the clock, so its page can be drawn ahead.
  const openedAt = useFirstValue(() => (pendingKey ? Date.now() : null));
  const drawnRef = useRef<Record<string, PlayableStepImage>>({});

  const [state, setState] = useState<PicturesState>(() => ({
    drawn: {},
    pending:
      openedAt === null
        ? []
        : getWaitingKeys({ drawn: {}, now: openedAt, startedAt: openedAt, steps }),
  }));

  useEffect(() => {
    const pending = pendingKey ? pendingKey.split(",") : [];

    if (pending.length === 0) {
      return;
    }

    const startedAt = openedAt ?? Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const poll = async () => {
      const asked = pending.filter((key) => !drawnRef.current[key]);
      const pictures = (await getLessonPictures?.(toStepIds(asked)).catch(() => [])) ?? [];

      if (cancelled) {
        return;
      }

      const drawn = { ...drawnRef.current, ...toDrawn(pictures) };
      drawnRef.current = drawn;
      const waiting = getWaitingKeys({ drawn, now: Date.now(), startedAt, steps });

      setState({ drawn, pending: waiting });

      if (waiting.length > 0) {
        timer = setTimeout(() => void poll(), POLL_MS);
      }
    };

    void poll();

    return () => {
      cancelled = true;

      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [getLessonPictures, openedAt, pendingKey, steps]);

  const lostKey = getLostNumberedScreens({
    drawn: state.drawn,
    pending: state.pending,
    steps,
  }).join(",");

  const leaveOut = useEffectEvent((stepIds: string[]) => onPicturesLost(stepIds));

  useEffect(() => {
    if (lostKey) {
      leaveOut(lostKey.split(","));
    }
  }, [lostKey]);

  return <LessonPicturesContext value={state}>{children}</LessonPicturesContext>;
}

function getStepPicture({ drawn, pending: waiting }: PicturesState, step: PlayableLibraryStep) {
  const own = "image" in step ? step.image : null;
  const image = own ?? drawn[step.id] ?? null;
  const asks = getImageRequest(step) !== null;
  const pending = !image && asks && waiting.includes(step.id);

  return { image, pending };
}

function useStepPicture(step: PlayableLibraryStep) {
  return getStepPicture(use(LessonPicturesContext), step);
}

/** Whether a question's `LessonStepPicture` draws anything: its picture, the wait for it, or what it would have shown. */
export function useShowsAskedPicture(step: PlayableLibraryStep): boolean {
  const { image } = useStepPicture(step);
  return Boolean(image) || getImageRequest(step) !== null;
}

export function useHasStepPicture(step: PlayableLibraryStep): boolean {
  const { image, pending } = useStepPicture(step);
  return Boolean(image) || pending;
}

export function useOptionPicture(step: PlayableLibraryStep, optionId: string) {
  const { drawn, pending: waiting } = use(LessonPicturesContext);
  const own = "optionPictures" in step ? step.optionPictures?.[optionId] : undefined;
  const image = own ?? drawn[pictureKey(step.id, optionId)] ?? null;
  const pending = !image && waiting.includes(pictureKey(step.id, optionId));

  return { image, pending };
}

export function useIsRequiredPictureDrawing(step: PlayableLibraryStep | null): boolean {
  const pictures = use(LessonPicturesContext);

  if (!step) {
    return false;
  }

  return getStepPicture(pictures, step).pending && "content" in step && asksNumberedPicture(step);
}

export function LessonPicturePending({
  children,
  ...props
}: Omit<React.ComponentProps<typeof MediaPending>, "icon">) {
  const t = useExtracted();

  return (
    <MediaPending {...props} icon={<ImageIcon aria-hidden="true" className="size-6 shrink-0" />}>
      <p role="status">{t("Drawing the picture…")}</p>
      {children}
    </MediaPending>
  );
}

function PictureFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex w-full justify-center", className)} data-slot="lesson-picture">
      {children}
    </div>
  );
}

function getProductParts(step: PlayableLibraryStep) {
  if (step.kind !== "explanation") {
    return {};
  }

  const { action, frame, ring, text, video } = step.content;
  return { frame, isLast: Boolean(action), ring, ringName: getRingName(text), video };
}

/** Every picture on a company's page is one of its product. A learner's own lesson has one here and there. */
function useIsProductPicture() {
  const { companyScreens } = useLessonPlayerConfig();

  return (
    image: PlayableStepImage,
    { frame, ring }: Pick<ReturnType<typeof getProductParts>, "frame" | "ring">,
  ): boolean => companyScreens !== null || Boolean(image.clip ?? frame ?? ring);
}

function StepImage({
  frame,
  image,
  priority,
  step,
}: {
  frame: LessonPictureFrame;
  image: PlayableStepImage;
  priority: boolean;
  step: PlayableLibraryStep;
}) {
  const { lesson } = useLessonPlayerConfig();
  const { actions, state } = useLessonPlayer();
  const isProduct = useIsProductPicture();
  const { ringName = null, video, ...parts } = getProductParts(step);

  return isProduct(image, parts) ? (
    <ProductPicture
      {...parts}
      image={image}
      onPress={actions.continue}
      priority={priority}
      ringName={ringName}
      video={video && { isWhole: state.queue[0] === step.id, title: lesson.title, url: video.url }}
    />
  ) : (
    <LessonStepImage frame={frame} image={image} priority={priority} />
  );
}

export function LessonStepPicture({
  asks = false,
  className,
  hero = false,
  priority = false,
  step,
}: {
  asks?: boolean;
  className?: string;
  hero?: boolean;
  priority?: boolean;
  step: PlayableLibraryStep;
}) {
  const { image, pending } = useStepPicture(step);
  const request = useMemo(() => getImageRequest(step), [step]);
  const frame = getFrame({ asks, hero });

  if (image) {
    return (
      <PictureFrame className={className}>
        <StepImage frame={frame} image={image} priority={priority} step={step} />
      </PictureFrame>
    );
  }

  if (pending) {
    return (
      <PictureFrame className={className}>
        <LessonPicturePending
          scrollable
          className={cn(PICTURE_BOX_CLASS, PICTURE_FRAME_CLASS[frame])}
          style={pictureBoxStyle(DRAWN_PICTURE_SIZE.scene)}
        >
          {asks && request?.alt && <p>{request.alt}</p>}
        </LessonPicturePending>
      </PictureFrame>
    );
  }

  if (!asks || !request) {
    return null;
  }

  return (
    <figure
      className={cn(
        "bg-muted/50 text-muted-foreground flex items-start gap-3 rounded-xl px-4 py-3 text-sm leading-relaxed",
        className,
      )}
    >
      <ImageIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <figcaption>{request.alt}</figcaption>
    </figure>
  );
}

function getFrame({ asks, hero }: { asks: boolean; hero: boolean }): LessonPictureFrame {
  if (hero) {
    return "hero";
  }

  return asks ? "question" : "inline";
}

export function UpcomingPictures({ steps }: { steps: readonly PlayableLibraryStep[] }) {
  const { drawn } = use(LessonPicturesContext);
  const isProduct = useIsProductPicture();

  const pictures = steps.flatMap((step) => {
    const image = ("image" in step ? step.image : null) ?? drawn[step.id];
    const options = "optionPictures" in step ? Object.values(step.optionPictures ?? {}) : [];
    const parts = getProductParts(step);

    return [
      ...(image ? [{ frame: parts.frame, image, isProduct: isProduct(image, parts) }] : []),
      ...options.map((option) => ({ frame: undefined, image: option, isProduct: false })),
    ];
  });

  if (pictures.length === 0) {
    return null;
  }

  return (
    <Activity mode="hidden">
      {pictures.map(({ frame, image, isProduct: isCompany }, index) =>
        isCompany ? (
          // Two screens of a lesson can show parts of one picture.
          // oxlint-disable-next-line react/no-array-index-key -- They have no state and never move.
          <UpcomingProductPicture frame={frame} image={image} key={`${image.id}:${index}`} />
        ) : (
          <LessonStepImage image={{ ...image, alt: "" }} key={image.id} loading="eager" />
        ),
      )}
    </Activity>
  );
}
