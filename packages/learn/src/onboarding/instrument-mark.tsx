import { type InstrumentChoice } from "@zoonk/core/goals/instrument-choice-contract";
import { GuitarIcon, MicVocalIcon, PianoIcon } from "lucide-react";

const STROKE = {
  "aria-hidden": true,
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: 2,
  viewBox: "0 0 24 24",
} as const;

function BowedIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...STROKE}>
      <path d="M12 2v9M10 4h4" />
      <path d="M12 9c-2.6 0-4 1.3-4 3 0 1.4 1 1.7 1 2.7S7 16.3 7 18.5C7 20.7 9.2 22 12 22s5-1.3 5-3.5-2-2.8-2-3.8 1-1.3 1-2.7c0-1.7-1.4-3-4-3Z" />
      <path d="M10.5 18h3" />
    </svg>
  );
}

function BrassIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...STROKE}>
      <path d="M2 10h12c3 0 5.5-1.3 8-4v10c-2.5-2.7-5-4-8-4" />
      <path d="M14 12H7a3 3 0 0 0 0 6h6a3 3 0 0 0 3-3v-2.5" />
      <path d="M7 10V6M10.5 10V6M14 10V6" />
    </svg>
  );
}

function SaxIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...STROKE}>
      <path d="M4 5h2.5C8.5 5 9 6 9 7.5V16a5 5 0 0 0 10 0v-5" />
      <path d="M13 7v9a1 1 0 0 0 2 0v-5h6" />
      <path d="M9 7.5C9 5 10 4 11 4s2 1 2 3" />
    </svg>
  );
}

function WoodwindIcon({ className }: { className?: string }) {
  return (
    <svg className={className} {...STROKE}>
      <g transform="rotate(45 12 12)">
        <rect height="22" rx="2" width="5" x="9.5" y="1" />
        <path d="M12 7h.01M12 11h.01M12 15h.01M12 19h.01" />
      </g>
    </svg>
  );
}

const SAXES: ReadonlySet<InstrumentChoice["id"]> = new Set(["altoSax", "sopranoSax", "tenorSax"]);

/** The instrument drawn small, beside its name. */
export function InstrumentMark({
  className,
  instrument: { family, id },
}: {
  className?: string;
  instrument: Pick<InstrumentChoice, "family" | "id">;
}) {
  switch (family) {
    case "bowed":
      return <BowedIcon className={className} />;
    case "brass":
      return <BrassIcon className={className} />;
    case "frets":
      return <GuitarIcon aria-hidden="true" className={className} />;
    case "keys":
      return <PianoIcon aria-hidden="true" className={className} />;
    case "voice":
      return <MicVocalIcon aria-hidden="true" className={className} />;
    case "woodwind":
      return SAXES.has(id) ? (
        <SaxIcon className={className} />
      ) : (
        <WoodwindIcon className={className} />
      );
    default:
      return family satisfies never;
  }
}
