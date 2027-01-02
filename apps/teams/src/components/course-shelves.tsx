import { getStartHref } from "@/lib/start-path";
import { CourseArt } from "@zoonk/learn/_components/course-cover";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { type ReactNode } from "react";
import { useLanguagesTitle, useShelfLanguages, useSubjectShelves } from "./shelves";

/** A press starts with it, before any account. */
function ShelfCover({
  art,
  name,
  picture,
}: {
  art?: ReactNode;
  name: string;
  picture?: StickerName;
}) {
  const locale = useAppLocale();

  return (
    <li>
      <a href={getStartHref({ locale, need: name })} rel="nofollow">
        <CourseArt
          loading="lazy"
          art={art}
          ground="learn"
          picture={picture ? getSticker(picture) : null}
        />
        <b>{name}</b>
      </a>
    </li>
  );
}

function Shelf({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section>
      <Headline size="goal">{title}</Headline>
      <ul>{children}</ul>
    </section>
  );
}

/** The same four shelves somebody finds inside. */
export function CourseShelves() {
  const languages = useShelfLanguages();
  const languagesTitle = useLanguagesTitle();

  return (
    <Field tone="paper">
      <div className="st-wrap st-room teams-shelves">
        {useSubjectShelves().map(({ id, subjects, title }) => (
          <Shelf key={id} title={title}>
            {subjects.map(({ name, picture }) => (
              <ShelfCover key={name} name={name} picture={picture} />
            ))}
          </Shelf>
        ))}
        <Shelf title={languagesTitle}>
          {languages.map(({ language, name }) => (
            <ShelfCover
              art={<LanguageFlag className="h-auto w-2/5" language={language} />}
              key={language}
              name={name}
            />
          ))}
        </Shelf>
      </div>
    </Field>
  );
}
