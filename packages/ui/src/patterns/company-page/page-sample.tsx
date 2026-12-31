import { buttonVariants } from "@zoonk/ui/components/button";
import { LookScope } from "./look-scope";

/**
 * A company's page in small: its own line as the title, its first lesson and a button. Nothing in it
 * can be pressed.
 */
export function PageSample({
  action,
  label,
  lesson,
  look,
  scheme,
  title,
}: Pick<React.ComponentProps<typeof LookScope>, "look" | "scheme"> & {
  action: string;
  /** What a screen reader says of it. Left out where the controls beside it say the same. */
  label?: string;
  lesson: { cover: React.ReactNode; title: string } | null;
  /** Left out under a page that says it. */
  title?: string;
}) {
  return (
    <div aria-hidden={label ? undefined : true} aria-label={label} role={label ? "img" : undefined}>
      <LookScope
        className="flex flex-col items-start gap-4 rounded-2xl border p-[min(--spacing(5),5vw)] select-none"
        inert
        look={look}
        scheme={scheme}
      >
        {title && (
          <p className="company-title text-2xl leading-8 text-balance wrap-anywhere">{title}</p>
        )}
        {lesson && (
          <div className="flex items-start gap-3.5 text-base leading-snug">
            <span className="flex h-lh items-center">{lesson.cover}</span>
            <span className="min-w-0 font-medium tracking-tight text-pretty wrap-anywhere">
              {lesson.title}
            </span>
          </div>
        )}
        {/* oxlint-disable-next-line zoonk/main-action-in-bar -- It's a picture of a button, which nobody presses. */}
        <span className={buttonVariants({ size: "lg" })}>{action}</span>
      </LookScope>
    </div>
  );
}
