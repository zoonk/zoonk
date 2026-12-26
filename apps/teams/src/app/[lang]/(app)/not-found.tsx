import { NothingHere } from "@/components/app/nothing-here";
import { useExtracted } from "next-intl";

/** One answer for a page that isn't there, a company somebody isn't in and a page their role doesn't have. */
export default function NotFound() {
  const t = useExtracted();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center p-5">
      <NothingHere title={t("Page not found")} />
    </main>
  );
}
