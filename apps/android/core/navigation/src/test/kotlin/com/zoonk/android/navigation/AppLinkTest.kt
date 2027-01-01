package com.zoonk.android.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AppLinkTest {
    @Test
    fun aLessonWithAnUnopenedStopDoesNotStartOnItsOwn() {
        assertNull(AppLink.parse("/learn/lesson-1?goal=g&set=s&stop=lesson:l1"))
        assertNull(AppLink.parse("/learn/lesson-1?goal=g&day=2026-09-30&ref=lesson:l1"))
    }

    private val goal = "0b3c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f"
    private val chapter = "d0000000-0000-4000-8000-000000000001"

    private val mainPages: List<Pair<String, AppRoute>> =
        listOf(
            "/" to AppRoute.Learn,
            "/today" to AppRoute.Learn,
            "/learn" to AppRoute.Learn,
            "/pt/learn?stage=710" to AppRoute.Stage(710),
            "/practice" to AppRoute.Practice,
            "/plan" to AppRoute.Plan(),
            "/plan?focus=choose" to AppRoute.Plan(focus = "choose"),
            "/plan?focus=choose&goal=goal-1" to AppRoute.Plan(focus = "choose", focusGoalId = "goal-1"),
            "/buddy" to AppRoute.Buddy(),
            "/buddy?ask=What%20is%20osmosis%3F" to AppRoute.Buddy(ask = "What is osmosis?"),
            "/plan/biology" to AppRoute.Subject("biology"),
            "/content/chapters/chapter-1" to AppRoute.Chapter("chapter-1"),
            "/content/units/unit-1" to AppRoute.LanguageUnit("unit-1"),
            "/exam" to AppRoute.Exam(),
            "/mock/new" to AppRoute.MockChooser,
            "/mind-maps" to AppRoute.MindMaps(),
            "/mind-maps#natural-sciences" to AppRoute.MindMaps(subject = "natural-sciences"),
            "/pt/mind-maps#ci%C3%AAncias" to AppRoute.MindMaps(subject = "ciências"),
            "/mind-maps/d0000000-0000-4000-8000-000000000001" to AppRoute.OwnMindMap("d0000000-0000-4000-8000-000000000001"),
            "/mind-maps/study?view=lessons" to AppRoute.MindMaps(),
            "/pt/map/fotossintese" to AppRoute.PublicMindMap("fotossintese"),
            "/m/K7QF2M9XHD4P" to AppRoute.SharedMindMap("K7QF2M9XHD4P"),
            "/brands" to AppRoute.Brands,
            "/following" to AppRoute.Brands,
            "/pt/b/halden-bikes" to AppRoute.Brand("halden-bikes"),
            "/b/halden-bikes/jobs" to AppRoute.Brand("halden-bikes", BrandTab.Jobs),
            "/pt/b/halden-bikes/topics/repairs" to AppRoute.Brand("halden-bikes", topic = "repairs"),
            "/b/halden-bikes/products/rain-bike" to AppRoute.Product("halden-bikes", "rain-bike"),
            "/b/halden-bikes/products/rain-bike/updates" to AppRoute.Product("halden-bikes", "rain-bike", ProductTab.Updates),
            "/b/halden-bikes/courses/quiet-chain" to AppRoute.CompanyCourse("halden-bikes", "quiet-chain"),
            "/pt/b/halden-bikes/lessons/quiet-chain" to AppRoute.CompanyLesson("halden-bikes", "quiet-chain"),
            "/b/halden-bikes/lessons/quiet-chain/clean-it" to
                AppRoute.CompanyLesson(
                    "halden-bikes",
                    "quiet-chain",
                    lessonSlug = "clean-it",
                ),
            "/b/halden-bikes/jobs/workshop-mechanic" to AppRoute.Job("halden-bikes", "workshop-mechanic"),
            "/pt/@Ana_Souza" to AppRoute.Person("ana_souza"),
            "/@ana_souza/projects" to AppRoute.Person("ana_souza", PersonTab.Projects),
            "/@ana_souza/projects/D0000000-0000-4000-8000-000000000001" to
                AppRoute.PersonProject("ana_souza", "d0000000-0000-4000-8000-000000000001"),
            "/@ana_souza/skills/d0000000-0000-4000-8000-000000000001" to
                AppRoute.Person("ana_souza", PersonTab.Skills, skillId = "d0000000-0000-4000-8000-000000000001"),
            "/page" to AppRoute.Person(),
            "/pt/page?do=photo" to AppRoute.Person(step = PageStep.Photo),
            "/page/interests" to AppRoute.Person(tab = PersonTab.Interests),
            "/mistakes" to AppRoute.Mistakes,
            "/lessons" to AppRoute.Lessons(),
            "/lessons?tab=saved" to AppRoute.Lessons(saved = true),
            "/saved-lessons" to AppRoute.Lessons(saved = true),
            "/completed-lessons" to AppRoute.Lessons(),
            "/certificates" to AppRoute.Certificates,
            "/c/K7QF2M9XHD4P" to AppRoute.Certificate("K7QF2M9XHD4P"),
            "/speaking" to AppRoute.Speaking,
            "/speaking/calls" to AppRoute.YourCalls,
            "/speaking/exam" to AppRoute.SpeakingExam,
            "/call?kind=practice&chapterId=$chapter" to AppRoute.Call("practice", chapterId = chapter),
            "/call?kind=personal&goalId=$goal" to AppRoute.Call("personal", goal),
            "/call?kind=examSpeaking&goalId=$goal&task=2" to AppRoute.Call("examSpeaking", goal, task = "2"),
            "/call?kind=speakingMock&goalId=$goal" to AppRoute.Call("speakingMock", goal),
            "/buddy/earlier-questions?cursor=old" to AppRoute.Buddy(),
            "/buddy/new" to AppRoute.Buddy(startsNew = true),
            "/collection" to AppRoute.Collection,
            "/buddy/new?ask=What%20is%20osmosis%3F" to AppRoute.Buddy(ask = "What is osmosis?", startsNew = true),
            "/buddy/0b3c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f" to AppRoute.Buddy(conversationId = "0b3c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f"),
            "/settings" to AppRoute.Settings,
            "/settings/appearance" to AppRoute.Preferences,
            "/settings/memory" to AppRoute.AboutYou,
            "/settings/privacy" to AppRoute.PrivacySettings,
            "/settings/reminders" to AppRoute.Reminders,
            "/settings/about-you" to AppRoute.AboutYou,
            "/settings/how-you-learn" to AppRoute.AboutYou,
            "/settings/about-you/watch" to AppRoute.ProfileQuestionEdit("watch"),
            "/profile" to AppRoute.Profile,
            "/subscription" to AppRoute.Subscription,
            "/pricing" to AppRoute.Subscription,
            "/pricing/brl" to AppRoute.Subscription,
            "/support" to AppRoute.Help,
            "/stats" to AppRoute.Statistics,
            "/level" to AppRoute.StatsLevel,
            "/energy" to AppRoute.StatsEnergy,
            "/activity" to AppRoute.StatsActivity,
            "/score" to AppRoute.StatsScore,
            "/patterns" to AppRoute.StatsPatterns,
            "/courses" to AppRoute.Catalog(),
            "/courses/math" to AppRoute.Catalog(category = "math"),
            "/start" to AppRoute.StartGoal(),
            "/start?goal=Pass%20the%20ENEM&plan=plan-1" to AppRoute.StartGoal(goal = "Pass the ENEM", planId = "plan-1"),
            "/start?draft=draft-1" to AppRoute.StartGoal(draftId = "draft-1"),
            "/start/goal-1" to AppRoute.GoalSetup("goal-1"),
            "/start/course/course-1" to AppRoute.CourseStart("course-1"),
            "/start/course/course-1?chapter=chapter-2" to AppRoute.CourseStart("course-1", "chapter-2"),
            "/start/course/course-1?job=T%C3%A9cnico" to AppRoute.CourseStart("course-1", job = "Técnico"),
            "/session" to AppRoute.Session(),
            "/session?block=block-1" to AppRoute.Session(blockId = "block-1"),
            "/session?goal=goal-1" to AppRoute.Session(goalId = "goal-1"),
            "/session?goal=goal-1&stop=practice" to AppRoute.Session(goalId = "goal-1", stopKey = "practice"),
            "/session?session=session-1&block=block-1" to AppRoute.Session(blockId = "block-1", sessionId = "session-1"),
            "/learn/lesson-1" to AppRoute.Lesson("lesson-1"),
            "/learn/lesson-1?session=session-1&answer=b" to AppRoute.Lesson("lesson-1", "session-1", "b"),
            "/mistakes/practice" to AppRoute.MistakePractice(),
            "/mistakes/practice?skill=skill-1" to AppRoute.MistakePractice("skill-1"),
            "/mistakes/practice?blockId=block-1" to AppRoute.MistakePractice(blockId = "block-1"),
            "/mistakes/practice?mockId=mock-1" to AppRoute.MistakePractice(mockId = "mock-1"),
            "/pattern/pattern-1" to AppRoute.Mistakes,
            "/test-out/test-out-1" to AppRoute.TestOut(testOutId = "test-out-1"),
            "/test-out/test-out-1?session=session-1" to AppRoute.TestOut(testOutId = "test-out-1", sessionId = "session-1"),
            "/skill-test/test-1" to AppRoute.SkillTest(skillTestId = "test-1"),
            "/skill-test?course=course-1&level=beginner&skill=skill-1&run=run-1" to
                AppRoute.SkillTest(courseId = "course-1", level = "beginner", profileSkillId = "skill-1", run = "run-1"),
            "/skill-test?language=es&level=B1" to AppRoute.SkillTest(targetLanguage = "es", level = "B1"),
            "/focus-test" to AppRoute.FocusTest(),
            "/focus-test?goal=goal-1" to AppRoute.FocusTest("goal-1"),
            "/placement-test" to AppRoute.PlacementTest(),
            "/level-test?testOut=1" to AppRoute.LevelTest(testOut = true),
            "/challenge/item-1" to AppRoute.Challenge("item-1"),
            "/challenge/item-1?session=session-1" to AppRoute.Challenge("item-1", "session-1"),
            "/checkpoint/block-1?session=session-1" to AppRoute.Checkpoint("block-1", "session-1"),
            "/essay/block-1" to AppRoute.Essay("block-1"),
            "/essay/block-1?writing=limit" to AppRoute.Essay("block-1"),
            "/essay/answers/attempt-1" to AppRoute.WritingAnswer("attempt-1"),
            "/mock/block-1" to AppRoute.Mock("block-1"),
            "/mock/block-1?session=session-1" to AppRoute.Mock("block-1", "session-1"),
            "/pronunciation" to AppRoute.Pronunciation(),
            "/pronunciation?goal=goal-1" to AppRoute.Pronunciation("goal-1"),
            "/conversation/conversation-1" to AppRoute.Conversation("conversation-1"),
            "/conversation/conversation-1?mock=mock-1" to AppRoute.Conversation("conversation-1", mock = "mock-1"),
            "/explain/goal-1" to AppRoute.Explain("goal-1"),
            "/plan-link/plan-1" to AppRoute.PlanLink("plan-1"),
            "/login" to AppRoute.Login,
            "/privacy" to AppRoute.Privacy,
            "/terms" to AppRoute.Terms,
            "/blog" to AppRoute.Blog,
        )

    /** Routes without a page of their own on main. */
    private val routesWithoutMainPages =
        setOf(
            // An old Buddy stack can restore this key, but links open Buddy directly.
            AppRoute.QuestionBlock::class.java,
            AppRoute.MindMap::class.java,
            // The study reader opens from the Mind maps page; no link leads to it.
            AppRoute.MindMapStudy::class.java,
            // A finished mission plays only over the press that finished it; no link opens one.
            AppRoute.MissionDone::class.java,
            // The API reads courses, chapters and lessons by id; main's catalog URLs carry slugs.
            AppRoute.CatalogCourse::class.java,
            AppRoute.CatalogChapter::class.java,
            AppRoute.CatalogLesson::class.java,
            // Sections of the terms, which links open as the terms.
            AppRoute.FairUse::class.java,
            AppRoute.PageRules::class.java,
            // Main credits its dependencies on the web; the app lists its own.
            AppRoute.Licenses::class.java,
            AppRoute.ClaimedCertificates::class.java,
        )

    @Test
    fun parsesEveryMainPage() {
        mainPages.forEach { (path, route) ->
            assertEquals(path, route, AppLink.parse(path))
            assertEquals(path, route, AppLink.parse("https://www.zoonk.com$path"))
        }
    }

    @Test
    fun coversEveryRoute() {
        val linked = mainPages.map { it.second.javaClass }.toSet()
        assertEquals(everyRouteClass, linked + routesWithoutMainPages)
        assertEquals(everyRouteClass, routeSamples.map { it.javaClass }.toSet())
    }

    @Test
    fun dropsMainsLanguagePrefix() {
        listOf("de", "en", "es", "fr", "it", "ja", "ko", "pl", "pt", "tr").forEach { language ->
            assertEquals(AppRoute.PlanLink("plan-1"), AppLink.parse("https://zoonk.com/$language/plan-link/plan-1"))
            assertEquals(AppRoute.Learn, AppLink.parse("https://zoonk.com/$language"))
            assertEquals(AppRoute.Subject("history"), AppLink.parse("/$language/plan/history"))
        }

        assertNull(AppLink.parse("/ar/plan-link/plan-1"))
    }

    @Test
    fun readsMainsHostsOnly() {
        assertEquals(AppRoute.Exam(), AppLink.parse("https://zoonk.com/exam"))
        assertEquals(AppRoute.Exam(), AppLink.parse("http://WWW.ZOONK.COM/exam"))
        assertNull(AppLink.parse("https://example.com/exam"))
        assertNull(AppLink.parse("https://zoonk.com.example.com/exam"))
        assertNull(AppLink.parse("//example.com/exam"))
        assertNull(AppLink.parse("mailto:hello@zoonk.com"))
        assertNull(AppLink.parse("exam"))
    }

    @Test
    fun readsQueryParametersAsMainDoes() {
        assertEquals(AppRoute.Session(), AppLink.parse("/session?block="))
        assertEquals(AppRoute.Session(blockId = "a"), AppLink.parse("/session?block=a&block=b"))
        assertEquals(AppRoute.Session(blockId = "a"), AppLink.parse("/session?preparing=1&block=a&limit=x"))
        assertEquals(AppRoute.Buddy(ask = "a + b"), AppLink.parse("/buddy?ask=a+%2B+b"))
        assertEquals(AppRoute.Exam(), AppLink.parse("/exam#notice"))
        assertEquals(AppRoute.Exam(), AppLink.parse("/exam/"))
        assertEquals(AppRoute.Exam(AppRoute.Exam.Section.Result), AppLink.parse("/exam?section=result"))
        assertEquals(AppRoute.Exam(AppRoute.Exam.Section.Speaking), AppLink.parse("/exam?section=speaking"))
    }

    @Test
    fun decodesPathSegments() {
        assertEquals(AppRoute.Subject("língua portuguesa"), AppLink.parse("/plan/l%C3%ADngua%20portuguesa"))
        assertEquals(AppRoute.Subject("c++"), AppLink.parse("/plan/c++"))
    }

    @Test
    fun hasNoRouteForPagesTheAppDoesntOpen() {
        listOf(
            "/b/zoonk/c/biology",
            "/b/zoonk/c/biology/ch/cells/l/membranes",
            "/auth/apple?token=abc",
            "/settings/unknown",
            "/mistakes/unknown",
            "/buddy/unknown",
            "/content/lessons/lesson-1",
            "/today/extra",
            "/plan/biology/extra",
            "/mind-maps/1-2-3-4-5",
            "/%zz",
            "/session?block=%zz",
            "https://zoonk.com/exam?x=<script>",
        ).forEach { path -> assertNull(path, AppLink.parse(path)) }
    }

    @Test
    fun webPagesOpenInTheAppsLanguage() {
        assertEquals("https://www.zoonk.com/en/privacy", AppLink.webUrl(AppRoute.Privacy, "en"))
        assertEquals("https://www.zoonk.com/pt/terms", AppLink.webUrl(AppRoute.Terms, "pt"))
        assertEquals("https://www.zoonk.com/terms", AppLink.webUrl(AppRoute.Terms, "ar"))
        assertEquals("https://blog.zoonk.com", AppLink.webUrl(AppRoute.Blog, "en"))
    }

    @Test
    fun sharedLinksLeaveTheLanguageToTheReader() {
        assertEquals("https://www.zoonk.com/plan-link/abc", AppLink.shareUrl("/plan-link/abc"))
    }
}
