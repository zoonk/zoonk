import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";

export function BeingReadSpinner({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <Spinner
      aria-label={t({
        description: "[being-read] Our AI is reading the document or jobs page.",
        id: "beingRead",
        message: "Reading",
      })}
      className={className}
    />
  );
}
