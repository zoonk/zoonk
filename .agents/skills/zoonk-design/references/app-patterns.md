# App patterns

Where things go in the learning app (`packages/learn`, `apps/main`): which template a page uses, what every page shares, and each area's rules. These files hold decisions only. A piece's sizes, classes, breakpoints and behavior live on the piece (its code, doc comment and `/design` specimen), and you find the piece by the words it shows ([find the piece](../SKILL.md#find-the-piece-before-you-build-one)).

None of them makes a sentence mandatory: where a pattern says a screen "shows" something, the fact is drawn by the first carrier that works ([the sketch](show-first.md#the-sketch)).

For any app page, read the frame and its template; then read only the area you're changing.

- [The frame and navigation](app-frame.md): the one frame, page widths and the aside, the sidebar, the tab bar, pushed pages, sidebar roots, sections, search, the account menu and the goal switcher.
- [Learn and Full plan](learn.md).
- [Page templates](app-pages.md): tab roots (Practice), detail pages (a subject), section pages (settings, statistics, Plus), browse (Explore courses).
- [What every page shares](app-every-page.md): sections, lists, status marks, notices, suggestions, failures, overlays, matching, a row's order, numbers, skeletons, prefetch, gates.
- [Subscribing and limits](limits.md): a paid feature, the subscription gate, caps.
- [Tasks and steps](tasks.md): the task frame, its column and aside, results, intros, lesson content.
- [Onboarding](onboarding.md): the flow that builds a plan, and its tests.
- [Exams, practice and mistakes](study-pages.md).
- [Statistics](statistics.md): Energy, Level and the charts.
- [Speaking](speaking.md): where a learner starts a call and finds past ones.
- [The public site](public-site.md), the catalog included.
- Elsewhere: [plan and progress](plan-and-progress.md), [an exam's plan](exam-plan.md), [language courses](language-courses.md), [language answers](language-answers.md), [the study loop](study-loop.md), [the buddy](buddy.md), [words](words.md).
