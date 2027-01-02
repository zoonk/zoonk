import { Trickster } from "@zoonk/ui/components/trickster";

/** The learner's buddy and the Trickster, face to face. */
export function DuelCard({ buddy }: { buddy: React.ReactNode }) {
  return (
    <div className="flex items-end justify-center gap-4 px-4 py-6">
      {buddy}
      <Trickster className="h-auto" expression="sly" style={{ width: "11em" }} />
    </div>
  );
}
