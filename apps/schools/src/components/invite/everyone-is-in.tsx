import { useExtracted } from "next-intl";

export function EveryoneIsIn() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm" role="status">
      {t("Everyone here can already log in.")}
    </p>
  );
}
