import { PostList } from "@/components/post-list";
import { MailIcon } from "lucide-react";

const INTRO = {
  newsletter: "News and offers",
  text: "Zoonk turns your goal into a plan of short lessons. Here's what we're building, and why.",
  title: "Zoonk blog",
};

export default function Home() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{INTRO.title}</h1>
      <div className="mb-10">
        <p className="text-muted-foreground mt-2 text-balance">{INTRO.text}</p>
        {process.env.NEWSLETTER_SIGNUP_SECRET?.trim() && (
          <a
            className="hit-area soft-link relative mt-4 flex w-fit items-center gap-2 text-sm font-medium"
            href="#newsletter-email"
          >
            <MailIcon aria-hidden="true" className="size-4" />
            {INTRO.newsletter}
          </a>
        )}
      </div>

      <PostList />
    </>
  );
}
