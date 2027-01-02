"use client";

import { CameraView } from "@/camera/camera-view";
import { type CardsReading } from "@/camera/cards.worker";
import { useCamera } from "@/camera/use-camera";
import { type SteadyCard, useCardReader } from "@/camera/use-card-reader";
import { type RoomStudent } from "@/lib/room/room-run";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useMemo } from "react";

type Seen = CardsReading["cards"][number];

/** A name is read at arm's length, whatever the camera's size. */
const NAMES_IN_HEIGHT = 38;
const OUTLINE_SHARE = 1 / 3;
/** From the back row a name would cover the cards beside it. */
const NAME_ROOM = 2;
const HALO_SHARE = 0.25;

/** A card's outline and whose it is, over the picture. It turns blue when it's read, whatever it says. */
function CardOutline({
  card: { corners },
  height,
  isRead,
  name,
}: {
  card: Seen;
  height: number;
  isRead: boolean;
  name: string;
}) {
  const bottom = Math.max(...corners.map(({ y }) => y));
  const middle = corners.reduce((sum, { x }) => sum + x, 0) / corners.length;
  const size = height / NAMES_IN_HEIGHT;
  const across = corners.map(({ x }) => x);
  const hasRoom = Math.max(...across) - Math.min(...across) > size * NAME_ROOM;

  return (
    <g>
      <polygon
        className={cn("fill-none", isRead ? "stroke-success" : "stroke-white/80")}
        points={corners.map(({ x, y }) => `${x},${y}`).join(" ")}
        strokeLinejoin="round"
        strokeWidth={size * OUTLINE_SHARE}
      />
      {hasRoom && (
        <text
          className="fill-white stroke-black/70 font-medium"
          fontSize={size}
          paintOrder="stroke"
          strokeLinejoin="round"
          strokeWidth={size * HALO_SHARE}
          textAnchor="middle"
          x={middle}
          y={bottom + size}
        >
          {name}
        </text>
      )}
    </g>
  );
}

/** The phone's camera reading a room of cards. A card that isn't one of this class's isn't drawn or counted. */
export function RoomCamera({
  answeredIds,
  className,
  isOn,
  most,
  onRead,
  round,
  students,
}: {
  answeredIds: ReadonlySet<string>;
  className?: string;
  isOn: boolean;
  /** How many choices there are. A side with none on it says nothing yet. */
  most: number;
  onRead: (answers: { choice: number; enrollmentId: string }[]) => void;
  round: string;
  students: readonly Pick<RoomStudent, "enrollmentId" | "isAway" | "name" | "number">[];
}) {
  const t = useExtracted();
  const { retry, state, videoRef } = useCamera({ isOn });

  const byNumber = useMemo(
    () =>
      new Map(
        students.flatMap((student) =>
          student.number === null || student.isAway ? [] : [[student.number, student] as const],
        ),
      ),
    [students],
  );

  const onSteady = (cards: SteadyCard[]) =>
    onRead(
      cards.flatMap(({ choice, number }) => {
        const student = byNumber.get(number);
        return student && choice < most ? [{ choice, enrollmentId: student.enrollmentId }] : [];
      }),
    );

  const seen = useCardReader({ isOn: isOn && state === "live", onSteady, round, videoRef });

  return (
    <CameraView
      className={className}
      label={t("The class, through this device’s camera")}
      onRetry={retry}
      state={state}
      videoRef={videoRef}
    >
      {seen && (
        <svg
          aria-hidden="true"
          className="absolute inset-0 size-full"
          preserveAspectRatio="xMidYMid slice"
          viewBox={`0 0 ${seen.width} ${seen.height}`}
        >
          {seen.cards.flatMap((card) => {
            const student = byNumber.get(card.number);

            return student ? (
              <CardOutline
                card={card}
                height={seen.height}
                isRead={answeredIds.has(student.enrollmentId)}
                key={card.number}
                name={student.name.short}
              />
            ) : (
              []
            );
          })}
        </svg>
      )}
    </CameraView>
  );
}
