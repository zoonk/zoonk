import { MarkdownLink } from "@/components/markdown-link";
import { PostPoster, type PosterSize } from "@/components/post-poster";
import { POSTS } from "@/lib/posts";
import { MailIcon } from "lucide-react";

const INTRO = {
  accent: "at Zoonk.",
  newsletter: "News and offers",
  text: "Zoonk turns your goal into a plan of short lessons.",
  title: "What’s new",
};

const PER_ROW = 3;

/** Three posters to a row, ending on rows of two when three don't come out even. */
function getSize({ count, index }: { count: number; index: number }): PosterSize {
  const inPairs = ((PER_ROW - (count % PER_ROW)) % PER_ROW) * 2;
  return index >= count - inPairs ? "half" : "third";
}

export default function Home() {
  const [newest, ...older] = POSTS;

  return (
    <div className="st-wrap blog-index">
      <MarkdownLink path="/" />
      <h1 className="st-headline" data-size="wide">
        {INTRO.title} <em>{INTRO.accent}</em>
      </h1>
      <p className="st-lead">{INTRO.text}</p>
      {process.env.NEWSLETTER_SIGNUP_SECRET?.trim() && (
        <a className="blog-news hit-area" href="#newsletter-email">
          <MailIcon aria-hidden="true" />
          {INTRO.newsletter}
        </a>
      )}

      <div className="st-wall blog-wall">
        {newest && <PostPoster post={newest} size="newest" />}
        {older.map((post, index) => (
          <PostPoster
            flip={index % 2 === 0}
            key={post.id}
            post={post}
            size={getSize({ count: older.length, index })}
          />
        ))}
      </div>
    </div>
  );
}
