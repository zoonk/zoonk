import { cn } from "@zoonk/ui/lib/utils";
import { useId } from "react";
import { buddyDefId, buddyDefUrl } from "./_buddy/buddy-parts";
import { type CharacterView, Part, type PartPose } from "./_character/part";
import {
  Brow,
  DefeatedFace,
  Grin,
  Mask,
  MaskEye,
  TRICKSTER_EXPRESSIONS,
  TRICKSTER_FACE_BOX,
  TRICKSTER_INK,
  TRICKSTER_POSES,
  type TricksterExpression,
  TricksterHead,
  TricksterHeadDefs,
  type TricksterPart,
} from "./_trickster/trickster-head";

export {
  TRICKSTER_POSES,
  type TricksterExpression,
  type TricksterPart,
} from "./_trickster/trickster-head";

const SHIELD_RIM =
  "M9.3 98.4 Q29 92 48.7 98.4 L48.7 115.2 Q48.7 132.6 29 143 Q9.3 132.6 9.3 115.2 Z";

const SHIELD_FACE =
  "M13.9 102 Q29 97.3 44.1 102 L44.1 115.2 Q44.1 129.1 29 137.7 Q13.9 129.1 13.9 115.2 Z";

const SHIELD_FRACTURE = "M30.9 93.6 L26.1 103.6 L32.5 112.9 L24.9 123.3 L28.8 141.8";

/** The halves overlap by a hair along the fracture, so the whole shield shows no seam. */
const SHIELD_HALVES = {
  left: "M0 86 L31.6 86 L31.6 90.8 L26.4 103.6 L32.8 112.9 L25.2 123.3 L29.3 145.4 L29.3 150 L0 150 Z",
  right:
    "M60 86 L31 86 L31 90.8 L25.8 103.6 L32.2 112.9 L24.6 123.3 L28.7 145.4 L28.7 150 L60 150 Z",
};

/** A right answer cracks the shield: the first mark, then the second. */
const SHIELD_CRACKS = [
  "M42.5 96.9 L38.3 103.1 L41.3 108.2",
  "M9.7 121.5 L16 119.4 L15.3 114 L19.3 112",
];

const SPARK_CENTERS = [
  [29, 110],
  [40.7, 102.5],
  [15, 116.8],
] as const;

const SPARK = "M0 -3.2 Q0.6 -0.6 3.2 0 Q0.6 0.6 0 3.2 Q-0.6 0.6 -3.2 0 Q-0.6 -0.6 0 -3.2 Z";

const SPARKS = [
  { scale: 2, x: -8, y: -7 },
  { scale: 1.5, x: 8.5, y: -4 },
  { scale: 1.2, x: 1, y: 8.5 },
] as const;

const NO_SWAPS: readonly TricksterExpression[] = [];

function TricksterDefs({ uid }: { uid: string }) {
  return (
    <defs>
      <TricksterHeadDefs expressions={TRICKSTER_EXPRESSIONS} uid={uid} />
      <linearGradient
        gradientUnits="userSpaceOnUse"
        id={buddyDefId(uid, "tail")}
        x1="86"
        x2="92"
        y1="92"
        y2="8"
      >
        <stop offset="0" stopColor="#8b5cf6" />
        <stop offset=".45" stopColor="#c084fc" />
        <stop offset=".8" stopColor="#ff9ad5" />
        <stop offset="1" stopColor="#ffd1ec" />
      </linearGradient>
      <clipPath id={buddyDefId(uid, "shield-left")}>
        <path d={SHIELD_HALVES.left} />
      </clipPath>
      <clipPath id={buddyDefId(uid, "shield-right")}>
        <path d={SHIELD_HALVES.right} />
      </clipPath>
      <clipPath id={buddyDefId(uid, "shield")}>
        <path d={SHIELD_RIM} />
      </clipPath>
    </defs>
  );
}

function Tail({ uid }: { uid: string }) {
  const tail = buddyDefUrl(uid, "tail");

  return (
    <>
      <path
        d="M73 34 A27 27 0 1 1 109.23 59.37 L102.51 47.67 A17 17 0 1 0 79.7 31.7 Z"
        fill={tail}
      />
      <circle cx="76.35" cy="32.85" fill={tail} r="3.55" />
      <path
        d="M105.9 53.5 C94.6 57.6 86 68 82 90"
        fill="none"
        stroke={tail}
        strokeLinecap="round"
        strokeWidth="13.5"
      />
      <path
        d="M78 27 A24 24 0 0 1 112.5 13.4"
        fill="none"
        opacity=".55"
        stroke="#fff"
        strokeLinecap="round"
        strokeWidth="2.2"
      />
    </>
  );
}

function SlyFace({ uid }: { uid: string }) {
  return (
    <>
      <Mask />
      <MaskEye
        expression="sly"
        glint={[54.8, 103.3, 1.3]}
        lid="M48.2 100.2 L63.8 99"
        pupil={[53.4, 104.6, 4]}
        side="left"
        uid={uid}
        white={[56, 103, 7.6, 8]}
      />
      <MaskEye
        expression="sly"
        glint={[80.9, 101.2, 1.4]}
        pupil={[79.4, 102.6, 4.2]}
        side="right"
        uid={uid}
        white={[82, 101, 7.6, 8.2]}
      />
      <Brow path="M46 88 Q54 86.5 62 89.5" side="left" />
      <Brow path="M74 84 Q82 75.5 92 81" side="right" />
      <Grin
        cheek="M88 111.5 Q92 111 93 108"
        fang="M59.5 122.6 L62 128 L65 123.6 Z"
        grin="M52 119 Q68 132 90 114 Q71 124.5 52 119 Z"
      />
    </>
  );
}

function SmugFace({ uid }: { uid: string }) {
  return (
    <>
      <Mask />
      <MaskEye
        expression="smug"
        glint={[58.4, 103.6, 1.3]}
        lid="M48.2 102.2 L63.8 101.2"
        pupil={[57, 105, 4]}
        side="left"
        uid={uid}
        white={[56, 103, 7.6, 8]}
      />
      <MaskEye
        expression="smug"
        glint={[84.5, 101.6, 1.4]}
        lid="M74.5 97.6 L89.5 96.6"
        pupil={[83, 103, 4.2]}
        side="right"
        uid={uid}
        white={[82, 101, 7.6, 8.2]}
      />
      <Brow path="M46 89.5 Q54 88.5 62 91" side="left" />
      <Brow path="M74 82.5 Q82 72.5 92 79" side="right" />
      <Grin
        cheek="M90.5 109.5 Q94.5 109 95.5 105.5"
        fang="M58.5 122.4 L61 128 L64 123.4 Z"
        grin="M50 118.5 Q68 133.5 92.5 111.5 Q71 125.5 50 118.5 Z"
      />
    </>
  );
}

function FaceDrawing({ expression, uid }: { expression: TricksterExpression; uid: string }) {
  switch (expression) {
    case "defeated":
      return <DefeatedFace uid={uid} />;
    case "smug":
      return <SmugFace uid={uid} />;
    case "sly":
      return <SlyFace uid={uid} />;
    default:
      return null;
  }
}

function TricksterFace({
  expression,
  hidden = false,
  uid,
}: {
  expression: TricksterExpression;
  hidden?: boolean;
  uid: string;
}) {
  return (
    <g data-face={expression} opacity={hidden ? 0 : undefined}>
      <FaceDrawing expression={expression} uid={uid} />
    </g>
  );
}

function ShieldCrack({ path }: { path: string }) {
  return (
    <path
      d={path}
      fill="none"
      stroke={TRICKSTER_INK}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  );
}

function ShieldDrawing({
  cracks,
  fracture,
  uid,
}: {
  cracks: number;
  fracture?: PartPose;
  uid: string;
}) {
  return (
    <>
      <path
        d={SHIELD_RIM}
        fill={buddyDefUrl(uid, "gold")}
        stroke="#c7861c"
        strokeLinejoin="round"
        strokeWidth="2.1"
      />
      <path
        d={SHIELD_FACE}
        fill="#f3edff"
        stroke="#c7861c"
        strokeLinejoin="round"
        strokeWidth="1.4"
      />
      <path
        d="M23.9 110.6 C23.9 103.8 34.1 103.8 34.1 110.1 C34.1 114 29 114.5 29 118.4"
        fill="none"
        stroke="#7c3aed"
        strokeLinecap="round"
        strokeWidth="3"
      />
      <circle cx="29" cy="123.6" fill="#7c3aed" r="1.9" />
      <path
        d="M12.3 100.6 Q19.7 98 26.7 97.1"
        fill="none"
        opacity=".75"
        stroke="#fff"
        strokeLinecap="round"
        strokeWidth="1.7"
      />
      {SHIELD_CRACKS.slice(0, cracks).map((path) => (
        <ShieldCrack key={path} path={path} />
      ))}
      <Part name="shield-fracture" pivot={[29, 117.5]} pose={fracture}>
        <ShieldCrack path={SHIELD_FRACTURE} />
      </Part>
    </>
  );
}

function ShieldSparks({ cracks }: { cracks: number }) {
  const [x, y] = SPARK_CENTERS[cracks] ?? SPARK_CENTERS[0];

  return (
    <Part name="shield-sparks" pivot={[x, y]} pose={{ opacity: 0 }}>
      {SPARKS.map((spark) => (
        <path
          d={SPARK}
          fill="#ffd34d"
          key={spark.x}
          stroke="#c7861c"
          strokeWidth=".3"
          transform={`translate(${x + spark.x} ${y + spark.y}) scale(${spark.scale})`}
        />
      ))}
    </Part>
  );
}

/**
 * His shield, in two halves that sit together until he is beaten. Each half carries the whole
 * drawing behind its own clip, so the pieces keep their marks as they fall apart.
 */
function Shield({
  cracks,
  parts,
  uid,
}: {
  cracks: number;
  parts: Partial<Record<TricksterPart, PartPose>>;
  uid: string;
}) {
  return (
    <Part name="shield" pivot={[29, 117.5]}>
      <Part name="shield-left" pivot={[18.6, 116.4]} pose={parts["shield-left"]}>
        <g clipPath={buddyDefUrl(uid, "shield-left")}>
          <ShieldDrawing cracks={cracks} fracture={parts["shield-fracture"]} uid={uid} />
        </g>
      </Part>
      <Part name="shield-right" pivot={[39.4, 116.4]} pose={parts["shield-right"]}>
        <g clipPath={buddyDefUrl(uid, "shield-right")}>
          <ShieldDrawing cracks={cracks} fracture={parts["shield-fracture"]} uid={uid} />
        </g>
      </Part>
      <g clipPath={buddyDefUrl(uid, "shield")}>
        <Part name="shield-glint" pivot={[29, 117.5]} pose={{ opacity: 0 }}>
          <path d="M22 88 L31 88 L21 148 L12 148 Z" fill="#fff" />
        </Part>
      </g>
      <ShieldSparks cracks={cracks} />
    </Part>
  );
}

export type TricksterProps = Omit<React.ComponentProps<"svg">, "children"> & {
  expression?: TricksterExpression;
  /** The marks right answers have left on his shield, before the one that breaks it. */
  cracks?: 0 | 1 | 2;
  label?: string;
  view?: CharacterView;
};

/** As the buddy's: a view's picture holds everything that view draws, in every expression. */
const BODY_BOX = "0 0 160 160";

export function TricksterFigure({
  className,
  cracks = 0,
  expression = "sly",
  label,
  swapFaces = NO_SWAPS,
  view = "body",
  ...props
}: TricksterProps & { swapFaces?: readonly TricksterExpression[] }) {
  const uid = useId().replaceAll(/[^\w-]/gu, "");
  const parts = TRICKSTER_POSES[expression];
  const whole = view === "body";

  return (
    <svg
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("size-24 shrink-0 overflow-visible", className)}
      data-slot="trickster"
      focusable="false"
      role={label ? "img" : undefined}
      viewBox={whole ? BODY_BOX : TRICKSTER_FACE_BOX}
      {...props}
    >
      <TricksterDefs uid={uid} />
      {whole && (
        <Part name="shadow" pivot={[72, 150]}>
          <ellipse cx="72" cy="150" fill="#000" opacity=".22" rx="26" ry="4" />
        </Part>
      )}
      <Part name="body" pivot={[72, 142]} pose={parts.body}>
        {whole && (
          <>
            <Part name="arm-left" pivot={[46, 116]} pose={parts["arm-left"]}>
              <ellipse
                cx="38"
                cy="124"
                fill="#7c3aed"
                rx="6.5"
                ry="8.5"
                transform="rotate(38 38 124)"
              />
            </Part>
            <Part name="arm-right" pivot={[98, 116]} pose={parts["arm-right"]}>
              <ellipse
                cx="106"
                cy="124"
                fill="#7c3aed"
                rx="6.5"
                ry="8.5"
                transform="rotate(-38 106 124)"
              />
            </Part>
          </>
        )}
        <Part name="head" pivot={[72, 140]}>
          {whole && (
            <Part name="tail" pivot={[86, 88]} pose={parts.tail}>
              <Tail uid={uid} />
            </Part>
          )}
          <TricksterHead
            crown={parts.crown}
            face={
              <>
                <TricksterFace expression={expression} uid={uid} />
                {swapFaces
                  .filter((swapped) => swapped !== expression)
                  .map((swapped) => (
                    <TricksterFace expression={swapped} hidden key={swapped} uid={uid} />
                  ))}
              </>
            }
            uid={uid}
          />
        </Part>
      </Part>
      {whole && <Shield cracks={cracks} parts={parts} uid={uid} />}
    </svg>
  );
}

/** Omit `label` only when adjacent text already names him. */
function Trickster(props: TricksterProps) {
  return <TricksterFigure {...props} />;
}

export { Trickster };
