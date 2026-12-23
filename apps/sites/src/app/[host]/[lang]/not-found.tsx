import {
  NOT_FOUND_ICON,
  getNotFoundWords,
} from "@zoonk/learner-web/components/learn/not-found-words";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";

export default async function MissingPage() {
  const words = await getNotFoundWords();

  return (
    <main className="mx-auto flex min-h-[75dvh] w-full max-w-sm flex-col justify-center gap-4 p-5">
      {NOT_FOUND_ICON}
      <h1 className="text-title">{words.title}</h1>
      <p className="text-muted-foreground">{words.description}</p>
      <Link className={buttonVariants({ size: "lg" })} href="/">
        {words.home}
      </Link>
    </main>
  );
}
