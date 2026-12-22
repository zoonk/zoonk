import postsData from "@/app/posts.json";
import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";

/** The posters' color fields (`@zoonk/ui/styles/posters.css`). */
const TONES = ["blue", "mint", "peach", "sky", "violet"] as const;
export type Tone = (typeof TONES)[number];

const BUDDY_EXPRESSIONS = [
  "cheer",
  "happy",
  "kind",
  "proud",
  "think",
  "wow",
] as const satisfies readonly BuddyExpression[];

/** A phone screenshot of the post, from `from` down to `to` of its 844 pixels. */
export type PostScreen = { from: number; name: string; to: number };

export type Post = {
  authorId: string;
  /** Zu's face, where Zu stands on the poster. */
  buddy?: (typeof BUDDY_EXPRESSIONS)[number];
  /** What the post's painted cover shows (`cover.webp`), for a post with no screens. */
  coverAlt?: string;
  date: string;
  id: string;
  /** The title's two halves on a poster, the second in the accent. */
  poster: readonly [first: string, second: string];
  /** The post's own screens: the first lies on its poster, both on its first screen. */
  screens: readonly PostScreen[];
  title: string;
  tone: Tone;
};

const RELEASE = /^(?<release>Zoonk \d+(?:\.\d+)+):/u;

/** `posts.json` is typed as plain strings, so a value the design doesn't have stops the build here. */
function pick<Value extends string>({
  id,
  options,
  value,
}: {
  id: string;
  options: readonly Value[];
  value: string;
}): Value {
  const found = options.find((option) => option === value);

  if (!found) {
    throw new Error(`posts.json: ${id} has "${value}"; use one of ${options.join(", ")}.`);
  }

  return found;
}

function toPost({ buddy, poster, screens = [], tone, ...post }: (typeof postsData)[number]): Post {
  const [first, second] = poster;

  if (!first || !second) {
    throw new Error(`posts.json: ${post.id} needs a "poster" title in two parts.`);
  }

  return {
    ...post,
    buddy: buddy ? pick({ id: post.id, options: BUDDY_EXPRESSIONS, value: buddy }) : undefined,
    poster: [first, second],
    screens,
    tone: pick({ id: post.id, options: TONES, value: tone }),
  };
}

/** Every post, the newest first. */
export const POSTS: readonly Post[] = postsData.map((post) => toPost(post));

/** The post a page's `# Title` names, so the page and the index can't disagree. */
export function getPostByTitle(title: string): Post {
  const post = POSTS.find((item) => item.title === title);

  if (!post) {
    throw new Error(`posts.json has no post titled "${title}".`);
  }

  return post;
}

/** A post's release, its day and its author: "Zoonk 2.12 · Dec 19". The title never repeats them. */
export function getPostNote({
  author,
  post,
  year,
}: {
  author?: string;
  post: Post;
  year?: "always";
}) {
  const newest = POSTS[0] ?? post;

  return [
    RELEASE.exec(post.title)?.groups?.release,
    formatIsoDate({
      isoDate: post.date,
      locale: "en",
      role: year ? "sentence" : "row",
      today: newest.date,
      year,
    }),
    author,
  ]
    .filter(Boolean)
    .join(FACT_SEPARATOR);
}
