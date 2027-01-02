import { getContactHref } from "@/lib/contact";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

export function TalkToUs({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <a className={className} href={getContactHref(useAppLocale())}>
      {t({
        description: "[talk-link] A link that opens an email to us, for a company with a question.",
        message: "Talk to us",
      })}
    </a>
  );
}
