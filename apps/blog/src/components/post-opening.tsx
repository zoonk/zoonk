import { getAuthor } from "@/lib/authors";
import { type Post, getPostNote } from "@/lib/posts";
import { Scene } from "@zoonk/ui/components/poster";
import { MarkdownLink } from "./markdown-link";
import { BuddyPiece, CoverPiece, Headline, type Placed, ScreenPiece } from "./scene";
import { SocialLink } from "./social-links";

const SCENE = { height: 640, phone: 330, phoneAlone: 250, width: 600 };

const FRONT: Placed = {
  at: { tilt: -4, width: 350, x: 50, y: 120 },
  phone: { tilt: -4, width: 218, x: 22, y: 60 },
};

const BACK: Placed = {
  at: { tilt: 5, width: 290, x: 336, y: 200 },
  phone: { tilt: 5, width: 176, x: 196, y: 108 },
};

const ALONE_COVER: Placed = {
  at: { tilt: 3, width: 640, x: 0, y: 180 },
  phone: { tilt: 3, width: 358, x: 16, y: 20 },
};

const BUDDY: Placed = {
  at: { tilt: 8, width: 190, x: 376, y: 36 },
  phone: { tilt: 8, width: 108, x: 250, y: 14 },
};

const ALONE_BUDDY: Placed = {
  at: { tilt: 0, width: 320, x: 140, y: 180 },
  phone: { tilt: 0, width: 160, x: 115, y: 6 },
};

function OpeningPieces({ post }: { post: Post }) {
  const [front, back] = post.screens;

  if (front) {
    return (
      <>
        {post.buddy && <BuddyPiece expression={post.buddy} place={BUDDY} tone={post.tone} />}
        {back && <ScreenPiece eager place={BACK} post={post} screen={back} />}
        <ScreenPiece eager place={FRONT} post={post} screen={front} />
      </>
    );
  }

  if (post.coverAlt) {
    return <CoverPiece alt={post.coverAlt} eager place={ALONE_COVER} post={post} />;
  }

  return post.buddy ? (
    <BuddyPiece expression={post.buddy} place={ALONE_BUDDY} tone={post.tone} />
  ) : null;
}

/** A post's first screen, in its poster's color: its title, who wrote it and when, and its screens. */
export function PostOpening({ post }: { post: Post }) {
  const author = getAuthor(post.authorId);

  return (
    <header className="st-field blog-opening not-prose" data-clip data-first data-tone={post.tone}>
      <MarkdownLink path={`/${post.id}`} />
      <div className="st-wrap st-beside">
        <div className="st-words">
          <Headline as="h1" post={post} size="hero" />
          <div className="blog-byline">
            <p className="st-note">{getPostNote({ post, year: "always" })}</p>
            {author && (
              <div className="flex items-center">
                <p className="st-note">{author.name}</p>
                {author.social.map((link) => (
                  <SocialLink key={link.label} link={link} />
                ))}
              </div>
            )}
          </div>
        </div>
        <Scene
          height={SCENE.height}
          phone={post.screens.length > 0 ? SCENE.phone : SCENE.phoneAlone}
          width={SCENE.width}
        >
          <OpeningPieces post={post} />
        </Scene>
      </div>
    </header>
  );
}
