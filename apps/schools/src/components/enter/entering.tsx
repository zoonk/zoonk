import { Spinner } from "@zoonk/ui/components/spinner";

/** While what somebody opened is on its way, with nothing to press. */
export function Entering({ label }: { label: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center" role="status">
      <Spinner aria-hidden="true" className="size-10" />
      <span className="sr-only">{label}</span>
    </main>
  );
}
