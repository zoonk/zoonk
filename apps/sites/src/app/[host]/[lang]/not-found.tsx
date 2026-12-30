import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  NOT_FOUND_ICON,
  getNotFoundWords,
} from "@zoonk/learner-web/components/learn/not-found-words";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";

export default async function MissingPage() {
  const words = await getNotFoundWords();

  return (
    <StepScreen
      actions={
        <EnterLink className="grow lg:grow-0" href="/" link={Link} size="lg">
          {words.home}
        </EnterLink>
      }
      line={words.description}
      mark={NOT_FOUND_ICON}
      title={words.title}
    />
  );
}
