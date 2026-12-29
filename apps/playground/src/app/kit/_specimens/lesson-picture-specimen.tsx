"use client";

import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { picture } from "./learn-fixtures";
import { SectionLabel, SpecimenPage } from "./specimen-page";

const PICTURES = [
  picture("camera"),
  picture("window"),
  picture("paint-palette"),
  picture("light-bulb"),
  picture("picture-frame"),
  picture("eye"),
  picture("cloud"),
  picture("candle"),
  picture("clock"),
  picture("sun"),
  picture("coffee-cup"),
  picture("receipt"),
  picture("pie-chart"),
  picture("pizza"),
  picture("price-tag"),
  null,
];

const SIZES = [
  { className: "size-8", label: "In a row", size: 32 },
  { className: "size-28", label: "On a cover", size: 112 },
] as const;

export function LessonPictureSpecimen({ state }: { state: string }) {
  return (
    <SpecimenPage>
      {SIZES.map(({ className, label, size }) => (
        <section className="flex flex-col gap-4" key={size}>
          <SectionLabel>{label}</SectionLabel>
          <div className="flex flex-wrap gap-4">
            {PICTURES.map((shown) => (
              <LessonPicture
                className={className}
                drawn={state === "drawn"}
                key={shown?.url ?? "none"}
                picture={shown}
                size={size}
              />
            ))}
          </div>
        </section>
      ))}
    </SpecimenPage>
  );
}
