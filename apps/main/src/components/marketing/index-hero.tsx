import { GoalForm } from "@/components/public/goal-form";
import { getAppLocale } from "@/i18n/locale";
import { getPathname } from "@/i18n/navigation";
import { type ReactNode } from "react";

const INDEX_FORM_ID = "goal";
export const INDEX_NOTE_ID = "goal-note";

/** The highlighted word or phrase of a headline, drawn in the accent color. */
export const em = (chunks: ReactNode) => <em>{chunks}</em>;

export const line = (chunks: ReactNode) => <span className="st-line">{chunks}</span>;

/** An index page's first screen: its name, its promise, the goal box, and what hangs from it. */
export async function IndexHero({
  children,
  example,
  name,
  title,
}: {
  children: ReactNode;
  example: string;
  name: string;
  title: ReactNode;
}) {
  const locale = await getAppLocale();

  return (
    <section className="st-hero st-wrap">
      <p className="st-eyebrow st-trim">{name}</p>
      <h1 className="st-display st-trim">{title}</h1>
      <GoalForm
        action={getPathname({ href: "/start", locale })}
        example={example}
        id={INDEX_FORM_ID}
        noteId={INDEX_NOTE_ID}
      />
      {children}
    </section>
  );
}
