import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { SpecimenPage } from "./specimen-page";

const COUNTS = [
  { done: 0, total: 1 },
  { done: 2, total: 3 },
  { done: 1, total: 6, underWay: 2 },
  { done: 5, total: 8, underWay: 3 },
  { done: 8, total: 8 },
  { done: 5, total: 13, underWay: 2 },
  { done: 3120, total: 5000 },
  { done: 60, total: 60 },
];

export function PeopleMeterSpecimen() {
  return (
    <SpecimenPage>
      {COUNTS.map((count) => (
        <div className="flex items-center gap-6" key={`${count.done}-${count.total}`}>
          <span className="w-28 font-mono text-xs tabular-nums">
            {count.done} of {count.total}
          </span>
          <PeopleMeter {...count} />
        </div>
      ))}
    </SpecimenPage>
  );
}
