import { showCode } from "@zoonk/core/schools/keys/key-code";
import { useExtracted } from "next-intl";

/** A code repeats letters, so each goes by its place too. */
function listLetters(half: string) {
  return Array.from(half, (letter, index) => ({ key: `${letter}${index}`, letter }));
}

/**
 * The room's computer as whoever types on it sees it: the address in its bar and the code in its boxes. Only a press
 * opens it, so there's always a browser to say the address.
 */
export function TheirScreen({ code }: { code: string | null }) {
  const t = useExtracted();
  const shown = code ? showCode(code) : null;

  return (
    <div className="flex flex-col items-center" dir="ltr">
      <div className="border-foreground/80 w-full max-w-md overflow-hidden rounded-2xl border-[6px]">
        <div className="bg-muted flex items-center gap-3 px-3 py-2">
          <span aria-hidden="true" className="flex gap-1.5">
            <span className="bg-foreground/15 size-2 rounded-full" />
            <span className="bg-foreground/15 size-2 rounded-full" />
            <span className="bg-foreground/15 size-2 rounded-full" />
          </span>
          <span className="bg-background min-w-0 flex-1 rounded-md px-2.5 py-1 font-mono text-sm wrap-anywhere">
            {`${globalThis.location.host}/board`}
          </span>
        </div>
        <div
          aria-busy={code === null}
          className="flex min-h-40 items-center justify-center gap-1.5 px-3 py-10"
        >
          {shown && (
            <span className="sr-only" data-slot="board-code">
              {shown}
            </span>
          )}
          {shown?.split("-").map((half) => (
            <span aria-hidden="true" className="flex gap-1.5 not-first:ms-2" key={half}>
              {listLetters(half).map(({ key, letter }) => (
                <span
                  className="border-input grid h-12 w-9 place-items-center rounded-lg border-2 text-2xl font-semibold"
                  key={key}
                >
                  {letter}
                </span>
              ))}
            </span>
          ))}
          {!shown && (
            <span className="sr-only" role="status">
              {t("Getting ready…")}
            </span>
          )}
        </div>
      </div>
      <span aria-hidden="true" className="bg-foreground/80 h-1.5 w-2/5 max-w-44 rounded-b-full" />
    </div>
  );
}
