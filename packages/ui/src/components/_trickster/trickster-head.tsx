import { useId } from "react";
import { buddyDefId, buddyDefUrl } from "../_buddy/buddy-parts";
import { Part, type PartPose } from "../_character/part";

/**
 * The Trickster's head, apart from his body, so a picture of his face alone (the Challenge wins
 * medal) draws without the tail, arms and shield.
 */

export const TRICKSTER_INK = "#2a1260";

/** The face view's box: the head and crown, without the tail. */
export const TRICKSTER_FACE_BOX = "25.5 51.5 93 93";
const PUPIL = "#16123a";

export type TricksterExpression = "sly" | "smug" | "defeated";

export type TricksterPart =
  | "arm-left"
  | "arm-right"
  | "body"
  | "crown"
  | "shield-fracture"
  | "shield-left"
  | "shield-right"
  | "tail";

export const TRICKSTER_POSES: Record<
  TricksterExpression,
  Partial<Record<TricksterPart, PartPose>>
> = {
  defeated: {
    "arm-left": { rotate: -22 },
    "arm-right": { rotate: 22 },
    body: { rotate: 5, scale: [1.03, 0.95] },
    crown: { rotate: -18, translate: [-3, 8] },
    "shield-fracture": { opacity: 1 },
    "shield-left": { rotate: -70, translate: [5, 21] },
    "shield-right": { rotate: 82, translate: [16, 24] },
    tail: { rotate: 16 },
  },
  sly: { "shield-fracture": { opacity: 0 } },
  smug: { crown: { rotate: -7 }, "shield-fracture": { opacity: 0 }, tail: { rotate: -5 } },
};

const LIDS: Record<TricksterExpression, { left: string; right: string }> = {
  defeated: {
    left: "M40 104.6 L70 100.4 L70 120 L40 120 Z",
    right: "M70 96.2 L96 100.6 L96 118 L70 118 Z",
  },
  sly: {
    left: "M40 100.6 L70 98.2 L70 120 L40 120 Z",
    right: "M70 95.4 L96 93.6 L96 118 L70 118 Z",
  },
  smug: {
    left: "M40 102.6 L70 100.4 L70 120 L40 120 Z",
    right: "M70 98 L96 96.4 L96 118 L70 118 Z",
  },
};

/** Every expression, for a picture that swaps between them. */
export const TRICKSTER_EXPRESSIONS: readonly TricksterExpression[] = ["sly", "smug", "defeated"];

/** The head's paints: its skin, the crown's gold and the eyelids of each expression drawn. */
export function TricksterHeadDefs({
  expressions,
  uid,
}: {
  expressions: readonly TricksterExpression[];
  uid: string;
}) {
  return (
    <>
      <radialGradient cx="34%" cy="28%" id={buddyDefId(uid, "skin")} r="80%">
        <stop offset="0" stopColor="#f3e9ff" />
        <stop offset=".3" stopColor="#c9aaff" />
        <stop offset=".72" stopColor="#8b5cf6" />
        <stop offset="1" stopColor="#4c1d95" />
      </radialGradient>
      <linearGradient id={buddyDefId(uid, "gold")} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#fff0b8" />
        <stop offset="1" stopColor="#f5b52e" />
      </linearGradient>
      {expressions.map((expression) => (
        <g key={expression}>
          <clipPath id={buddyDefId(uid, `lid-left-${expression}`)}>
            <path d={LIDS[expression].left} />
          </clipPath>
          <clipPath id={buddyDefId(uid, `lid-right-${expression}`)}>
            <path d={LIDS[expression].right} />
          </clipPath>
        </g>
      ))}
    </>
  );
}

export function MaskEye({
  expression,
  glint,
  lid,
  pupil,
  side,
  uid,
  white,
}: {
  expression: TricksterExpression;
  glint: readonly [cx: number, cy: number, radius: number];
  lid?: string;
  pupil: readonly [cx: number, cy: number, radius: number];
  side: "left" | "right";
  uid: string;
  white: readonly [cx: number, cy: number, rx: number, ry: number];
}) {
  return (
    <Part name={`eye-${side}`} pivot={[white[0], white[1]]}>
      <g clipPath={buddyDefUrl(uid, `lid-${side}-${expression}`)}>
        <ellipse cx={white[0]} cy={white[1]} fill="#fff" rx={white[2]} ry={white[3]} />
      </g>
      {lid && <path d={lid} stroke={TRICKSTER_INK} strokeLinecap="round" strokeWidth="2.6" />}
      <Part name={`pupil-${side}`} pivot={[pupil[0], pupil[1]]}>
        <circle cx={pupil[0]} cy={pupil[1]} fill={PUPIL} r={pupil[2]} />
        <circle cx={glint[0]} cy={glint[1]} fill="#fff" r={glint[2]} />
      </Part>
    </Part>
  );
}

export function Brow({ path, side }: { path: string; side: "left" | "right" }) {
  return (
    <Part name={`brow-${side}`} pivot={side === "left" ? [54, 88] : [83, 81]}>
      <path d={path} fill="none" stroke={TRICKSTER_INK} strokeLinecap="round" strokeWidth="3.2" />
    </Part>
  );
}

export function Mask() {
  return (
    <Part name="mask" pivot={[70, 102]}>
      <path
        d="M41 99 Q47 90 60 94 Q67 96.5 72 94 Q86 86 98 92 Q100 104 91 110 Q80 114.5 72.5 106.5 Q68.5 103.5 64.5 106.5 Q54 115 45 110 Q39 105 41 99 Z"
        fill={TRICKSTER_INK}
      />
    </Part>
  );
}

export function Grin({ cheek, fang, grin }: { cheek: string; fang: string; grin: string }) {
  return (
    <Part name="mouth" pivot={[70, 120]}>
      <path
        d={grin}
        fill={TRICKSTER_INK}
        stroke={TRICKSTER_INK}
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <path d={fang} fill="#fff" />
      <path d={cheek} fill="none" stroke={TRICKSTER_INK} strokeLinecap="round" strokeWidth="2.4" />
    </Part>
  );
}

export function DefeatedFace({ uid }: { uid: string }) {
  return (
    <>
      <Mask />
      <MaskEye
        expression="defeated"
        glint={[56.4, 106.3, 1.3]}
        lid="M47.6 103.7 L63.6 101.5"
        pupil={[55, 107.5, 4]}
        side="left"
        uid={uid}
        white={[56, 103, 7.6, 8]}
      />
      <MaskEye
        expression="defeated"
        glint={[82.4, 104.8, 1.4]}
        lid="M74.6 97.4 L89.6 99.9"
        pupil={[81, 106, 4.2]}
        side="right"
        uid={uid}
        white={[82, 101, 7.6, 8.2]}
      />
      <Brow path="M45 92.5 Q53 89.5 61.5 85.5" side="left" />
      <Brow path="M75 82 Q83 82.5 92 87.5" side="right" />
      <Part name="mouth" pivot={[70, 121]}>
        <path
          d="M56 123.5 Q60.5 119 65 122 Q70 125.5 75 121.5 Q80 118 85.5 122.5"
          fill="none"
          stroke={TRICKSTER_INK}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
        />
      </Part>
      <Part name="sweat" pivot={[104, 84]}>
        <path
          d="M104 77 Q99.2 84.4 101.4 87 Q104 89.4 106.6 87 Q108.8 84.4 104 77 Z"
          fill="#a8ddff"
        />
        <circle cx="102.6" cy="85.2" fill="#fff" opacity=".8" r="1" />
      </Part>
    </>
  );
}

function Crown({ uid }: { uid: string }) {
  return (
    <g transform="rotate(-20 51 66) translate(36 55) scale(0.75)">
      <path
        d="M5 25 L3 8 L12.5 16 L20 3.5 L27.5 16 L37 8 L35 25 Z"
        fill={buddyDefUrl(uid, "gold")}
        stroke="#c7861c"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <rect
        fill="#f7c24a"
        height="6"
        rx="2"
        stroke="#c7861c"
        strokeWidth="1.6"
        width="31"
        x="4.5"
        y="21.5"
      />
      <circle cx="3" cy="8" fill="#7cf5ff" r="2.6" />
      <circle cx="37" cy="8" fill="#7cf5ff" r="2.6" />
      <circle cx="20" cy="3.5" fill="#ff7ac6" r="3" />
      <circle cx="20" cy="24.5" fill="#ff7ac6" r="2" />
    </g>
  );
}

/** His head: the skin and its shine, the face given, and the crown at its pose. */
export function TricksterHead({
  crown,
  face,
  uid,
}: {
  crown?: PartPose;
  face: React.ReactNode;
  uid: string;
}) {
  return (
    <>
      <circle cx="72" cy="106" fill={buddyDefUrl(uid, "skin")} r="36" />
      <ellipse
        cx="58"
        cy="84"
        fill="#fff"
        opacity=".45"
        rx="11"
        ry="6"
        transform="rotate(-28 58 84)"
      />
      <circle cx="93" cy="92" fill="#fff" opacity=".35" r="2" />
      <Part name="face" pivot={[70, 104]}>
        {face}
      </Part>
      <Part name="crown" pivot={[51, 66]} pose={crown}>
        <Crown uid={uid} />
      </Part>
    </>
  );
}

/** His face view, beaten, as the Trickster draws it: the Challenge wins medal's middle. */
export function BeatenTricksterFace({ className }: { className?: string }) {
  const uid = useId().replaceAll(/[^\w-]/gu, "");
  const pose = TRICKSTER_POSES.defeated;

  return (
    <svg
      aria-hidden
      className={className}
      data-slot="trickster"
      focusable="false"
      viewBox={TRICKSTER_FACE_BOX}
    >
      <defs>
        <TricksterHeadDefs expressions={["defeated"]} uid={uid} />
      </defs>
      <Part name="body" pivot={[72, 142]} pose={pose.body}>
        <Part name="head" pivot={[72, 140]}>
          <TricksterHead
            crown={pose.crown}
            face={
              <g data-face="defeated">
                <DefeatedFace uid={uid} />
              </g>
            }
            uid={uid}
          />
        </Part>
      </Part>
    </svg>
  );
}
