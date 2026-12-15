/**
 * Next checks at build that a tap on any page under this layout shows something at once, and reads
 * each page with these sample values to do it. The root layout can't hold them: a page may answer
 * whole, without a shell, only when no layout above it asks for that check, and the library's
 * course, chapter and lesson pages do.
 */
export const instant = {
  unstable_samples: [
    {
      cookies: [
        { name: "__Secure-better-auth.session_token", value: null },
        { name: "better-auth.session_token", value: null },
        { name: "tz", value: null },
        { name: "ZOONK_USAGE_DATA", value: null },
      ],
      headers: [
        ["accept-language", null],
        ["host", "www.zoonk.com"],
        ["next-action", null],
        ["rsc", null],
        ["x-vercel-ip-country", null],
        ["x-vercel-ip-timezone", null],
      ],
      params: {
        attemptId: "sample",
        blockId: "sample",
        brandSlug: "sample",
        chapterId: "sample",
        chapterSlug: "sample",
        code: "sample",
        conversationId: "sample",
        courseId: "sample",
        courseSlug: "sample",
        goalId: "sample",
        id: "sample",
        lang: "en",
        lessonId: "sample",
        lessonSlug: "sample",
        patternId: "sample",
        planId: "sample",
        planItemId: "sample",
        question: "sample",
        slug: "sample",
        subject: "sample",
        testOutId: "sample",
      },
      searchParams: {
        again: null,
        answer: null,
        at: null,
        block: null,
        blockId: null,
        day: null,
        draft: null,
        error: null,
        from: null,
        goal: null,
        lesson: null,
        mock: null,
        mockId: null,
        mockPage: null,
        moved: null,
        next: null,
        period: null,
        plan: null,
        ref: null,
        review: null,
        session: null,
        skill: null,
        status: null,
        stop: null,
        stripe_checkout: null,
        task: null,
        token: null,
        user_code: null,
        view: null,
      },
    },
  ],
};

export default function InstantLayout({ children }: LayoutProps<"/[lang]">) {
  return children;
}
