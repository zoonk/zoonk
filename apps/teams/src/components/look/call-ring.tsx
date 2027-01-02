import { cn } from "@zoonk/ui/lib/utils";

const RING_CLASS =
  "bg-kind-conversation/20 duration-fill absolute inset-0 rounded-full transition-[scale] ease-out";

/** Around whoever is on a call: two rings that open while they speak and close as they stop. */
export function CallRing({
  children,
  className,
  isSpeaking,
}: {
  /** Their `PracticeFace`. */
  children: React.ReactNode;
  className?: string;
  isSpeaking: boolean;
}) {
  return (
    <span
      className={cn("relative inline-grid place-items-center", className)}
      data-slot="call-ring"
      data-speaking={isSpeaking || undefined}
    >
      <span aria-hidden="true" className={cn(RING_CLASS, isSpeaking ? "scale-128" : "scale-108")} />
      <span
        aria-hidden="true"
        className={cn(RING_CLASS, "duration-settle", isSpeaking ? "scale-114" : "scale-108")}
      />
      <span className="relative">{children}</span>
    </span>
  );
}
