"use client";

import { useExtracted } from "next-intl";
import { type ProductPictureFile, drawScreen, ringOn } from "./product-drawing";

const TABLET = { height: 420, width: 600 };
const ACCENT = "#ff6a1a";
const BUTTON = { height: 72, width: 264, x: 312, y: 324 };

const SPOTS = [
  { x: 110, y: 214 },
  { x: 262, y: 96 },
  { x: 452, y: 168 },
];

/** From a circle's middle to its number's baseline. */
const NUMBER_DROP = 9;

const PATH = "M110 214C130 130 190 96 262 96S420 96 452 168";

/** The tablet beside a made-up robot arm: where the arm goes, and what to press. */
function draw({ action, spots, title }: { action: string; spots: number; title: string }) {
  return drawScreen({
    ...TABLET,
    children: (
      <>
        <div
          style={{
            fontSize: 26,
            fontWeight: 600,
            left: 28,
            lineHeight: "36px",
            position: "absolute",
            top: 20,
          }}
        >
          {title}
        </div>
        <svg
          height="310"
          style={{ left: 0, position: "absolute", top: 0 }}
          viewBox="0 0 600 310"
          xmlns="http://www.w3.org/2000/svg"
          width="600"
        >
          <path
            d="M0 280H600M60 280V70M140 280V70M220 280V70M300 280V70M380 280V70M460 280V70M540 280V70M28 210H572M28 140H572"
            stroke="#2b2f37"
            strokeWidth="1.5"
          />
          <path
            d={PATH}
            fill="none"
            stroke="#7d8492"
            strokeDasharray={spots === SPOTS.length ? undefined : "4 12"}
            strokeLinecap="round"
            strokeWidth="5"
          />
          {SPOTS.map(({ x, y }, index) => (
            <g key={x}>
              <circle
                cx={x}
                cy={y}
                fill={index < spots ? ACCENT : "#111318"}
                r="25"
                stroke={index < spots ? ACCENT : "#fff"}
                strokeWidth="4"
              />
              <text
                fill="#fff"
                fontFamily="system-ui, sans-serif"
                fontSize="25"
                fontWeight="700"
                textAnchor="middle"
                x={x}
                y={y + NUMBER_DROP}
              >
                {index + 1}
              </text>
            </g>
          ))}
        </svg>
        <div
          style={{
            background: ACCENT,
            borderRadius: 16,
            color: "#1a0a00",
            fontSize: 26,
            fontWeight: 700,
            height: BUTTON.height,
            left: BUTTON.x,
            lineHeight: `${BUTTON.height}px`,
            overflow: "hidden",
            position: "absolute",
            textAlign: "center",
            textOverflow: "ellipsis",
            top: BUTTON.y,
            whiteSpace: "nowrap",
            width: BUTTON.width,
          }}
        >
          {action}
        </div>
      </>
    ),
    style: { background: "#111318", color: "#f4f5f7" },
  });
}

/** The robot maker's own screens, one picture each. */
export function useRobotScreens(): Record<"play" | "save", ProductPictureFile> {
  const t = useExtracted("brandDemo");

  const title = t({
    description: "On a made-up robot arm's tablet: the places the arm goes, numbered on a map.",
    message: "Spots",
  });

  return {
    play: draw({
      action: t({
        description: "A button on a made-up robot arm's tablet: the arm goes through its places.",
        message: "Run",
      }),
      spots: SPOTS.length,
      title,
    }),
    save: draw({
      action: t({
        description:
          "A button on a made-up robot arm's tablet: keeps where the arm is as one of its places.",
        message: "Save this spot",
      }),
      spots: SPOTS.length - 1,
      title,
    }),
  };
}

const RING_ROOM = 6;

export const ROBOT_BUTTON_RING = ringOn({ box: BUTTON, picture: TABLET, room: RING_ROOM });
