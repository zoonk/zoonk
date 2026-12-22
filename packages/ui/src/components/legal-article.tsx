import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps } from "react";
import "./legal-article.css";

/**
 * A long legal text, such as a privacy policy. Japanese and Korean headings keep normal tracking:
 * the tightening that suits Latin letters crowds their full-width characters. Japanese has no
 * spaces, so its headings break between phrases instead of mid-word.
 */
export function LegalArticle({ className, ...props }: ComponentProps<"article">) {
  return (
    <article
      className={cn(
        "legal-article prose mx-auto w-full max-w-[704px] px-4 pt-6 pb-24 sm:px-6 sm:pt-10 [&_li>ul]:my-2 [&:is(:lang(ja),:lang(ko))_:is(h1,h2,h3)]:tracking-normal [&:lang(ja)_:is(h1,h2,h3)]:[word-break:auto-phrase]",
        className,
      )}
      {...props}
    />
  );
}
