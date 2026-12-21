import { PostPoster } from "@/components/post-poster";
import { ReadNext } from "@/components/read-next";
import { POSTS } from "@/lib/posts";

const READ_NEXT_TITLE = "Read next";
const READ_NEXT_COUNT = 7;

const READ_NEXT = POSTS.slice(0, READ_NEXT_COUNT).map((post, index) => ({
  id: post.id,
  poster: <PostPoster flip={index % 2 === 0} key={post.id} post={post} />,
}));

export default function PostLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <article className="blog-post prose prose-neutral dark:prose-invert">{children}</article>

      <section className="blog-next">
        <h2 className="st-wrap st-headline" data-size="small">
          {READ_NEXT_TITLE}
        </h2>
        <ReadNext label={READ_NEXT_TITLE} posters={READ_NEXT} />
      </section>
    </>
  );
}
