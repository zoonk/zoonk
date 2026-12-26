import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { useIdeasTitle, useLanguagesTitle, useShelfKinds } from "./shelves";

export function CourseShelves() {
  const { ideas, languages } = useShelfKinds();

  return (
    <Field tone="paper">
      <div className="st-wrap st-room teams-shelves">
        <section>
          <Headline size="small">{useLanguagesTitle()}</Headline>
          <ul className="teams-shelf-cards">
            {languages.map(({ language, name }) => (
              <li key={language}>
                {name}
                <LanguageFlag language={language} />
              </li>
            ))}
          </ul>
        </section>
        <section>
          <Headline size="small">{useIdeasTitle()}</Headline>
          <ul className="teams-shelf-ideas">
            {ideas.map((idea) => (
              <li key={idea}>{idea}</li>
            ))}
          </ul>
        </section>
      </div>
    </Field>
  );
}
