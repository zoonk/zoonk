import { PostOpening } from "@/components/post-opening";
import { getPostByTitle } from "@/lib/posts";
import { type MDXComponents } from "mdx/types";

/** A post's `# Title` draws its whole first screen, from what `posts.json` says about it. */
function PostTitle({ children }: { children?: unknown }) {
  return <PostOpening post={getPostByTitle(typeof children === "string" ? children : "")} />;
}

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return { ...components, h1: PostTitle };
}
