import { AwardIcon } from "lucide-react";
import { TextLine } from "./drawing-parts";

/** A certificate with nobody's name on it yet. */
export function CertificateCard() {
  return (
    <div className="p-4">
      <div className="ring-border flex flex-col items-center gap-3.5 rounded-xl px-6 py-7 ring-2 ring-inset">
        <AwardIcon className="text-success size-14" strokeWidth={1.5} />
        <TextLine className="bg-foreground/60 h-3" width={62} />
        <TextLine width={84} />
        <TextLine width={46} />
      </div>
    </div>
  );
}
