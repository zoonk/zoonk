import { formatPostDate, getPostsByYear } from "@/lib/posts";
import Link from "next/link";

export function PostList() {
  const postsByYear = getPostsByYear();
  const yearGroups = [...postsByYear.entries()];

  return (
    <ul>
      {yearGroups.map(([year, posts], groupIndex) => (
        <li key={year} className={groupIndex > 0 ? "mt-10" : ""}>
          <h2 className="text-muted-foreground mb-3 text-sm font-medium">{year}</h2>

          <ul>
            {posts.map((post) => {
              const href = `/${post.id}` as const;

              return (
                <li key={post.id}>
                  <Link
                    href={href}
                    className="group focus-visible:ring-ring/50 hit-area relative -mx-1.5 flex items-baseline gap-4 rounded-lg px-1.5 py-3 text-sm outline-none focus-visible:ring-[3px]"
                  >
                    <span className="group-hover:bg-muted -mx-1.5 min-w-0 grow rounded-lg px-1.5 py-0.5 text-balance wrap-anywhere transition-colors">
                      {post.title}
                    </span>

                    <span className="text-muted-foreground shrink-0 text-xs whitespace-nowrap">
                      {formatPostDate({ isoDate: post.date, year: "never" })}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}
