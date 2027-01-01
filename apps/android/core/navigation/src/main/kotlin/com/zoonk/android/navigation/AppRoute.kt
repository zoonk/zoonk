package com.zoonk.android.navigation

import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable
import kotlinx.serialization.Transient

/** The views of a brand's page, each at main's `/b/{brand}/{path}`. */
enum class BrandTab(
    val path: String?,
) {
    Courses(null),
    Products("products"),
    Jobs("jobs"),
    People("people"),
}

/** The views of a product's page, each at main's `/b/{brand}/products/{product}/{path}`. */
enum class ProductTab(
    val path: String?,
) {
    Courses(null),
    Updates("updates"),
    Jobs("jobs"),
    People("people"),
}

/** The views of somebody's page, each at main's `/@{username}/{path}`. The first with something in it is the page itself. */
enum class PersonTab(
    val path: String,
) {
    Experience("experience"),
    Projects("projects"),
    Skills("skills"),
    Interests("interests"),
}

/** What a step of the learner's somewhere else asks their own page to open, main's `/page?do={asked}`. */
enum class PageStep(
    val asked: String,
) {
    Work("work"),
    Line("line"),
    Photo("photo"),
    Publish("publish"),
}

/**
 * Every page of main's app (`apps/main/src/app/[lang]`) as a typed route, plus the two screens
 * Android shows on their own where main draws them inside another page (a session's question
 * block, a mind map's viewer). [AppLink] reads main's URLs into them. Features open them only
 * through [AppNavigator], and each lane draws its own routes in its `<Name>Navigation.kt`.
 */
@Serializable
sealed interface AppRoute : NavKey {
    @Serializable
    data object Learn : AppRoute

    @Serializable
    data object Practice : AppRoute

    @Serializable
    data class Stage(
        val stageId: Long,
    ) : AppRoute

    /** `focus` opens the Plan to one of its choices (`time`, `choose`, `everything`), as Learn's links do. */
    @Serializable
    data class Plan(
        val focus: String? = null,
        val focusGoalId: String? = null,
    ) : AppRoute

    /**
     * The buddy's conversation [conversationId] (main's `/buddy/{id}`), a new one ([startsNew], main's
     * `/buddy/new`), or the one a visit opens. [ask] waits in a new conversation's composer, as search
     * leaves it: only the learner's own send asks it.
     */
    @Serializable
    data class Buddy(
        val ask: String? = null,
        val conversationId: String? = null,
        val startsNew: Boolean = false,
    ) : AppRoute

    /** The buddy's glasses and the Challenge wins trophy, pushed from the buddy. */
    @Serializable
    data object Collection : AppRoute

    @Serializable
    data class Subject(
        val subjectKey: String,
    ) : AppRoute

    @Serializable
    data class Chapter(
        val chapterId: String,
    ) : AppRoute

    @Serializable
    data class LanguageUnit(
        val chapterId: String,
    ) : AppRoute

    /** [speaking] opens it at its Speaking section, as main's `?section=speaking` does. */
    @Serializable
    data class Exam(
        val section: Section? = null,
    ) : AppRoute {
        enum class Section { Speaking, Result }
    }

    @Serializable
    data object MockChooser : AppRoute

    /** [subject] opens the grid at that subject's maps, as main's `/mind-maps#key` does. */
    @Serializable
    data class MindMaps(
        val subject: String? = null,
    ) : AppRoute

    @Serializable
    data object Mistakes : AppRoute

    /** [saved] opens it on its Saved tab, as main's `?tab=saved` does. */
    @Serializable
    data class Lessons(
        val saved: Boolean = false,
    ) : AppRoute

    @Serializable
    data object Certificates : AppRoute

    @Serializable
    data class ClaimedCertificates(
        val codes: List<String>,
    ) : AppRoute

    @Serializable
    data class Certificate(
        val code: String,
    ) : AppRoute

    @Serializable
    data object Speaking : AppRoute

    @Serializable
    data object SpeakingExam : AppRoute

    @Serializable
    data object YourCalls : AppRoute

    @Serializable
    data object Settings : AppRoute

    @Serializable
    data object Preferences : AppRoute

    /** Settings' Privacy page; [Privacy] is the policy on the web. */
    @Serializable
    data object PrivacySettings : AppRoute

    @Serializable
    data object Reminders : AppRoute

    @Serializable
    data object AboutYou : AppRoute

    @Serializable
    data class ProfileQuestionEdit(
        val question: String,
    ) : AppRoute

    @Serializable
    data object Profile : AppRoute

    @Serializable
    data object Subscription : AppRoute

    @Serializable
    data object Help : AppRoute

    @Serializable
    data object Licenses : AppRoute

    @Serializable
    data object Statistics : AppRoute

    @Serializable
    data object StatsLevel : AppRoute

    @Serializable
    data object StatsEnergy : AppRoute

    @Serializable
    data object StatsActivity : AppRoute

    @Serializable
    data object StatsScore : AppRoute

    @Serializable
    data object StatsPatterns : AppRoute

    @Serializable
    data object Brands : AppRoute

    /** [tab] and [topic], the last part of a topic's address, are what the page opens on. */
    @Serializable
    data class Brand(
        val slug: String,
        val tab: BrandTab = BrandTab.Courses,
        val topic: String? = null,
    ) : AppRoute

    @Serializable
    data class Product(
        val brandSlug: String,
        val slug: String,
        val tab: ProductTab = ProductTab.Courses,
    ) : AppRoute

    @Serializable
    data class CompanyCourse(
        val brandSlug: String,
        val slug: String,
    ) : AppRoute

    @Serializable
    data class CompanyLesson(
        val brandSlug: String,
        val courseSlug: String,
        /** Null for a lesson by itself. */
        val lessonSlug: String? = null,
    ) : AppRoute

    @Serializable
    data class Job(
        val brandSlug: String,
        val slug: String,
    ) : AppRoute

    /**
     * Somebody's page, the learner's own included, which without a [username] is main's `/page`. [skillId] opens what's behind
     * that skill, and [step] what a step of their own asks for.
     */
    @Serializable
    data class Person(
        val username: String? = null,
        val tab: PersonTab? = null,
        val skillId: String? = null,
        val step: PageStep? = null,
    ) : AppRoute

    /** Something somebody made; without a [username], the learner. */
    @Serializable
    data class PersonProject(
        val username: String?,
        val projectId: String,
    ) : AppRoute

    @Serializable
    data class Catalog(
        val category: String? = null,
    ) : AppRoute

    // The API reads courses, chapters and lessons by id; main's catalog URLs carry slugs.
    @Serializable
    data class CatalogCourse(
        val courseId: String,
    ) : AppRoute

    /** A shared chapter sits in several courses, numbered differently in each: `courseId` is the one it was opened from. */
    @Serializable
    data class CatalogChapter(
        val chapterId: String,
        val courseId: String,
    ) : AppRoute

    @Serializable
    data class CatalogLesson(
        val lessonId: String,
        val chapterId: String,
        val courseId: String,
    ) : AppRoute

    /**
     * `goal` fills the box (reading it waits for the learner's tap); `planId` starts from a shared
     * plan; `draftId` shows a goal already sent, which opening only reads; `attach` opens the paperclip's
     * menu, for a paperclip pressed on a goal box outside it.
     */
    @Serializable
    data class StartGoal(
        val goal: String? = null,
        val planId: String? = null,
        val draftId: String? = null,
        val attach: Boolean = false,
    ) : AppRoute

    /**
     * [tailor] asks every setup question still ahead, also once lesson 1 was started. [personalize] opens on the questions:
     * the learner chose Personalize on the overview before the goal was made, or started a shared plan, whose lessons they
     * already saw, so the overview isn't shown. [reveal] shows the plan's reveal though the plan already counts as seen, as
     * lesson 1's "See plan" leads.
     */
    @Serializable
    data class GoalSetup(
        val goalId: String,
        val tailor: Boolean = false,
        val personalize: Boolean = false,
        val reveal: Boolean = false,
    ) : AppRoute

    /**
     * A whole onboarding mission finished by the press that opened this: one screen of its story over where the press was
     * going, which its Continue uncovers. [next] is the mission that follows, with its [nextSteps].
     */
    @Serializable
    data class MissionDone(
        val mission: String,
        val total: Int,
        val next: String? = null,
        val nextSteps: Int = 0,
    ) : AppRoute

    /** [job] is one of an exam page's jobs, phases or papers, by name. */
    @Serializable
    data class CourseStart(
        val courseId: String,
        val chapterId: String? = null,
        val job: String? = null,
    ) : AppRoute

    /**
     * What's next in a goal: the active one without [goalId], and its next stop without [stopKey]. [writing] is what that
     * stop waits for, written by the run [generationId]. [storyId] plays a story a tap handed over first, and [blockId] with
     * [sessionId] reads back a finished block's.
     */
    @Serializable
    data class Session(
        val goalId: String? = null,
        val stopKey: String? = null,
        val writing: String? = null,
        val generationId: String? = null,
        val storyId: String? = null,
        val blockId: String? = null,
        val sessionId: String? = null,
    ) : AppRoute

    /** A practice or review block of a session, which main plays inside its session screen. */
    @Serializable
    data class QuestionBlock(
        val sessionId: String,
        val blockId: String,
    ) : AppRoute

    /**
     * `firstAnswer` is the option a visitor picked on the lesson's public page, checked as the first step.
     * `fromCatalog`: opened from a public catalog page, so a guest's lesson ends with "Build my plan"; opened
     * anywhere else in the app, it ends as a learner's. [goalId]: a goal's lesson 1, opened from that goal's setup or
     * Learn's wait for it, so its start counts for that goal even when another is active.
     */
    @Serializable
    data class Lesson(
        val lessonId: String,
        val sessionId: String? = null,
        val firstAnswer: String? = null,
        val fromCatalog: Boolean = false,
        val blockId: String? = null,
        val stop: Stop? = null,
        val tried: Tried? = null,
        val goalId: String? = null,
    ) : AppRoute {
        /**
         * A lesson to try, opened from a goal box ([goalId] null) or from the wait of the learner's goal [goalId]: it counts
         * for that goal, and its end leads back there.
         */
        @Serializable
        data class Tried(
            val goalId: String? = null,
        )

        @Serializable
        data class Stop(
            val goalId: String,
            val key: String,
        )
    }

    /**
     * One scope at a time: the whole notebook, a skill's mistakes, a day's block ([blockId]) or a
     * finished mock's ([mockId]). A day's block names its [sessionId], whose next stop its end leads to.
     */
    @Serializable
    data class MistakePractice(
        val skillId: String? = null,
        val blockId: String? = null,
        val mockId: String? = null,
        val sessionId: String? = null,
    ) : AppRoute

    /**
     * `/skill-test/{skillTestId}`: the sitting of a skill's test, which gives it its check. `/skill-test` is what comes before
     * its clock starts, by what it tests: a course's level, or a language's. [profileSkillId] is the skill they typed that it's
     * for, and [run] writes its questions.
     */
    @Serializable
    data class SkillTest(
        val skillTestId: String? = null,
        val courseId: String? = null,
        val targetLanguage: String? = null,
        val level: String? = null,
        val profileSkillId: String? = null,
        val run: String? = null,
    ) : AppRoute

    /**
     * `/test-out/{testOutId}`: a test-out's sitting. An offer's tap opens it by what it covers instead, a [chapterId] or a
     * language [level], which starts it (or goes on with the open one of that scope).
     */
    @Serializable
    data class TestOut(
        val testOutId: String? = null,
        val chapterId: String? = null,
        val level: String? = null,
        val sessionId: String? = null,
    ) : AppRoute

    /** Without `goalId`, the goal in the switcher. [start]: Learn's "Start the test" already offered it, so it starts on open; no link sets it. */
    @Serializable
    data class FocusTest(
        val goalId: String? = null,
        val start: Boolean = false,
    ) : AppRoute

    /** `/placement-test`: a learn course's test of what the learner knows, opened from its plan or a lesson's offer. */
    @Serializable
    data class PlacementTest(
        val goalId: String? = null,
    ) : AppRoute

    /** `/level-test`: a language course's level test from its plan; [testOut] comes with the level's test-out picked. */
    @Serializable
    data class LevelTest(
        val goalId: String? = null,
        val testOut: Boolean = false,
    ) : AppRoute

    @Serializable
    data class Challenge(
        val planItemId: String,
        val sessionId: String? = null,
    ) : AppRoute

    @Serializable
    data class Checkpoint(
        val blockId: String,
        val sessionId: String? = null,
    ) : AppRoute

    /**
     * A start's answer belongs to the current visit. Restoring the route only restores the block ID.
     */
    @Serializable
    data class Essay(
        val blockId: String,
        @Transient val writing: String? = null,
        @Transient val taskDescription: String? = null,
        @Transient val taskMinutes: Int? = null,
        @Transient val taskLines: Int? = null,
        @Transient val taskNumber: Int? = null,
        @Transient val taskTotal: Int? = null,
        @Transient val taskDistinctLines: Boolean = false,
        @Transient val rewriteAdmissionId: String? = null,
    ) : AppRoute

    @Serializable
    data class WritingAnswer(
        val attemptId: String,
    ) : AppRoute

    @Serializable
    data class Mock(
        val blockId: String,
        val sessionId: String? = null,
    ) : AppRoute

    /** A chapter's mind map full screen, which main opens over its mind maps page, on the goal that opened it. */
    @Serializable
    data class MindMap(
        val goalId: String,
        val chapterId: String,
    ) : AppRoute

    /**
     * A goal's tab of maps one at a time, full screen: [tab] is `chapters`, `lessons` or `saved`, and
     * [start] the map to open at (a chapter's id, then a lesson's after a slash), or none for where
     * this device stopped.
     */
    @Serializable
    data class MindMapStudy(
        val goalId: String,
        val tab: String,
        val start: String? = null,
    ) : AppRoute

    /** One of the learner's own maps (main's `/mind-maps/{id}`): its wait and then the map, at one address. */
    @Serializable
    data class OwnMindMap(
        val mindMapId: String,
    ) : AppRoute

    /** A public map anyone opens by its address (main's `/map/{slug}`). */
    @Serializable
    data class PublicMindMap(
        val slug: String,
    ) : AppRoute

    /** A private map its owner shared by a link (main's `/m/{code}`). */
    @Serializable
    data class SharedMindMap(
        val code: String,
    ) : AppRoute

    @Serializable
    data class Pronunciation(
        val goalId: String? = null,
    ) : AppRoute

    @Serializable
    data class Call(
        val kind: String,
        val goalId: String? = null,
        val chapterId: String? = null,
        val scenarioId: String? = null,
        val task: String? = null,
    ) : AppRoute

    /** [mock] is the mock a call returns to. */
    @Serializable
    data class Conversation(
        val conversationId: String,
        val mock: String? = null,
    ) : AppRoute

    @Serializable
    data class Explain(
        val goalId: String,
    ) : AppRoute

    @Serializable
    data class PlanLink(
        val planId: String,
    ) : AppRoute

    @Serializable
    data object Login : AppRoute

    /** A page main keeps on the web (DECISIONS #5), which [AppNavigator] opens in a Custom Tab. */
    @Serializable
    sealed interface WebPage : AppRoute {
        /** The page's path on main, without the language. */
        val path: String
    }

    @Serializable
    data object Privacy : WebPage {
        override val path = "/privacy"
    }

    @Serializable
    data object Terms : WebPage {
        override val path = "/terms"
    }

    @Serializable
    data object Blog : WebPage {
        override val path = "/blog"
    }

    @Serializable
    data object FairUse : WebPage {
        override val path = "/terms#fair-use"
    }

    @Serializable
    data object PageRules : WebPage {
        override val path = "/terms#your-page"
    }
}

sealed interface Presentation {
    data class Tab(
        val tab: AppTab,
    ) : Presentation

    data object Push : Presentation

    /** Pushed on the current tab too, and left as a whole: closing it returns to where it opened. */
    data class Section(
        val section: AppSection,
    ) : Presentation

    /** Full screen over the frame (no navigation bar, rail or drawer), with a close action. */
    data object Task : Presentation

    data object Web : Presentation
}

enum class AppSection {
    Settings,
    Statistics,
    Catalog,
    Onboarding,
}

/** What a screen needs before it can show anything of its own; [ShellGate] shows the rest. */
enum class Requirement {
    None,

    /** Reads can start during restore. The screen waits for the result before offering visitor actions. */
    Viewer,
    ResolvedSession,

    /** A session, a guest's included (main's `AuthGate`). */
    Account,

    FollowedGoal,
}

val AppRoute.presentation: Presentation
    get() =
        when (this) {
            AppRoute.Learn -> Presentation.Tab(AppTab.Learn)

            AppRoute.Practice -> Presentation.Tab(AppTab.Practice)

            is AppRoute.Plan, is AppRoute.Stage -> Presentation.Push

            is AppRoute.Buddy -> Presentation.Tab(AppTab.Buddy)

            is AppRoute.Subject, is AppRoute.Chapter, is AppRoute.LanguageUnit, is AppRoute.Exam,
            AppRoute.MockChooser, is AppRoute.MindMaps, AppRoute.Mistakes, is AppRoute.Lessons,
            AppRoute.Speaking, AppRoute.SpeakingExam, AppRoute.YourCalls, AppRoute.Collection,
            AppRoute.Certificates, is AppRoute.Certificate, is AppRoute.ClaimedCertificates,
            AppRoute.Brands, is AppRoute.Brand, is AppRoute.Product, is AppRoute.CompanyCourse, is AppRoute.Job,
            is AppRoute.Person, is AppRoute.PersonProject,
            -> Presentation.Push

            AppRoute.Settings, AppRoute.Preferences, AppRoute.Reminders, AppRoute.Profile, AppRoute.AboutYou,
            is AppRoute.ProfileQuestionEdit, AppRoute.PrivacySettings,
            AppRoute.Subscription, AppRoute.Help, AppRoute.Licenses,
            -> Presentation.Section(AppSection.Settings)

            AppRoute.Statistics, AppRoute.StatsLevel, AppRoute.StatsEnergy, AppRoute.StatsActivity,
            AppRoute.StatsScore, AppRoute.StatsPatterns,
            -> Presentation.Section(AppSection.Statistics)

            is AppRoute.Catalog, is AppRoute.CatalogCourse, is AppRoute.CatalogChapter,
            is AppRoute.CatalogLesson,
            -> Presentation.Section(AppSection.Catalog)

            is AppRoute.StartGoal, is AppRoute.GoalSetup, is AppRoute.CourseStart,
            -> Presentation.Section(AppSection.Onboarding)

            is AppRoute.Session, is AppRoute.QuestionBlock, is AppRoute.Lesson,
            is AppRoute.MistakePractice, is AppRoute.TestOut, is AppRoute.SkillTest,
            is AppRoute.FocusTest, is AppRoute.PlacementTest, is AppRoute.LevelTest, is AppRoute.Challenge,
            is AppRoute.Checkpoint, is AppRoute.Essay, is AppRoute.WritingAnswer, is AppRoute.Mock, is AppRoute.MindMap,
            is AppRoute.MindMapStudy, is AppRoute.OwnMindMap, is AppRoute.PublicMindMap, is AppRoute.SharedMindMap,
            is AppRoute.Pronunciation, is AppRoute.Call, is AppRoute.Conversation, is AppRoute.Explain,
            is AppRoute.PlanLink, AppRoute.Login, is AppRoute.MissionDone, is AppRoute.CompanyLesson,
            -> Presentation.Task

            is AppRoute.WebPage -> Presentation.Web
        }

val AppRoute.requirement: Requirement
    get() =
        when (this) {
            is AppRoute.Subject, is AppRoute.Chapter, is AppRoute.LanguageUnit,
            is AppRoute.Exam, AppRoute.MockChooser, is AppRoute.MindMap, is AppRoute.MindMapStudy,
            AppRoute.Speaking, AppRoute.SpeakingExam, AppRoute.YourCalls, is AppRoute.TestOut,
            is AppRoute.FocusTest, is AppRoute.PlacementTest, is AppRoute.LevelTest,
            -> Requirement.FollowedGoal

            is AppRoute.CourseStart, is AppRoute.Lesson, is AppRoute.PlanLink -> Requirement.Viewer

            is AppRoute.StartGoal, AppRoute.Login -> Requirement.ResolvedSession

            // Main's Plan without a goal offers its own goal box; every learner can make mind maps of their own.
            AppRoute.Practice, is AppRoute.Stage, is AppRoute.Plan, is AppRoute.MindMaps, is AppRoute.OwnMindMap,
            is AppRoute.Buddy, AppRoute.Collection, AppRoute.PrivacySettings,
            AppRoute.Reminders, AppRoute.Profile,
            AppRoute.AboutYou, is AppRoute.ProfileQuestionEdit, AppRoute.Statistics,
            AppRoute.StatsLevel, AppRoute.StatsEnergy, AppRoute.StatsActivity, AppRoute.StatsScore,
            AppRoute.StatsPatterns, is AppRoute.GoalSetup,
            is AppRoute.Session, is AppRoute.QuestionBlock,
            AppRoute.Mistakes, is AppRoute.Lessons, is AppRoute.MistakePractice, is AppRoute.Challenge,
            is AppRoute.Checkpoint, is AppRoute.Essay, is AppRoute.WritingAnswer, is AppRoute.Mock, is AppRoute.Pronunciation,
            is AppRoute.Call, is AppRoute.Conversation, is AppRoute.Explain,
            AppRoute.Certificates, is AppRoute.Certificate, is AppRoute.ClaimedCertificates, is AppRoute.MissionDone,
            is AppRoute.SkillTest,
            -> Requirement.Account

            is AppRoute.Person -> if (username == null) Requirement.Account else Requirement.None

            is AppRoute.PersonProject -> if (username == null) Requirement.Account else Requirement.None

            else -> Requirement.None
        }

/** The page a task belongs to, which a link from outside the app opens under it, so closing the task leads there. */
val AppRoute.pageBeneath: AppRoute?
    get() =
        (this as? AppRoute.CompanyLesson)?.let {
            if (it.lessonSlug == null) AppRoute.Brand(it.brandSlug) else AppRoute.CompanyCourse(it.brandSlug, it.courseSlug)
        }

val AppRoute.section: AppSection?
    get() = (presentation as? Presentation.Section)?.section

/**
 * The tab a page belongs to (main's `getActiveTab`), where a link from outside the app opens it: the
 * Practice tools on Practice, the buddy's pages on the buddy, everything else on Learn.
 */
val AppRoute.homeTab: AppTab
    get() =
        when (this) {
            AppRoute.Practice, AppRoute.MockChooser, AppRoute.Mistakes, is AppRoute.Lessons,
            AppRoute.Speaking, AppRoute.SpeakingExam, AppRoute.YourCalls,
            is AppRoute.MindMaps, is AppRoute.OwnMindMap, is AppRoute.PublicMindMap, is AppRoute.SharedMindMap,
            -> AppTab.Practice

            is AppRoute.Buddy, AppRoute.Collection -> AppTab.Buddy

            else -> AppTab.Learn
        }
