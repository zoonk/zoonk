package com.zoonk.android.navigation

/** Main's first path segment for this route's page, as main's failure reports name the screen; Android's own pages name theirs. */
val AppRoute.screen: String
    get() =
        when (this) {
            AppRoute.Learn, is AppRoute.Stage -> "learn"

            AppRoute.Practice -> "practice"

            is AppRoute.Plan, is AppRoute.Subject -> "plan"

            is AppRoute.Buddy -> "buddy"

            AppRoute.Collection -> "collection"

            is AppRoute.Chapter, is AppRoute.LanguageUnit -> "content"

            is AppRoute.Exam -> "exam"

            AppRoute.MockChooser, is AppRoute.Mock -> "mock"

            is AppRoute.MindMaps, is AppRoute.MindMap, is AppRoute.MindMapStudy, is AppRoute.OwnMindMap -> "mind-maps"

            is AppRoute.PublicMindMap -> "map"

            is AppRoute.SharedMindMap -> "m"

            AppRoute.Mistakes, is AppRoute.MistakePractice -> "mistakes"

            is AppRoute.Lessons -> "lessons"

            AppRoute.Certificates, is AppRoute.ClaimedCertificates -> "certificates"

            is AppRoute.Certificate -> "c"

            AppRoute.Speaking, AppRoute.SpeakingExam, AppRoute.YourCalls -> "speaking"

            AppRoute.Brands -> "brands"

            is AppRoute.Ask -> "ask"

            // Never whose it is.
            is AppRoute.Person, is AppRoute.PersonProject -> "person"

            AppRoute.Settings, AppRoute.Preferences, AppRoute.PrivacySettings, AppRoute.Reminders,
            AppRoute.AboutYou, is AppRoute.ProfileQuestionEdit,
            -> "settings"

            AppRoute.Profile -> "profile"

            AppRoute.Subscription -> "subscription"

            AppRoute.Help -> "support"

            AppRoute.Licenses -> "licenses"

            AppRoute.Statistics -> "stats"

            AppRoute.StatsLevel -> "level"

            AppRoute.StatsEnergy -> "energy"

            AppRoute.StatsActivity -> "activity"

            AppRoute.StatsScore -> "score"

            AppRoute.StatsPatterns -> "patterns"

            is AppRoute.Catalog -> "courses"

            is AppRoute.CatalogCourse, is AppRoute.CatalogChapter, is AppRoute.CatalogLesson, is AppRoute.Brand,
            is AppRoute.Product, is AppRoute.BrandCourse, is AppRoute.Job,
            -> "b"

            is AppRoute.StartGoal, is AppRoute.GoalSetup, is AppRoute.CourseStart -> "start"

            is AppRoute.Session, is AppRoute.QuestionBlock -> "session"

            is AppRoute.Lesson -> "learn"

            is AppRoute.TestOut -> "test-out"

            is AppRoute.SkillTest -> "skill-test"

            is AppRoute.FocusTest -> "focus-test"

            is AppRoute.PlacementTest -> "placement-test"

            is AppRoute.LevelTest -> "level-test"

            is AppRoute.Challenge -> "challenge"

            is AppRoute.Checkpoint -> "checkpoint"

            is AppRoute.Essay, is AppRoute.WritingAnswer -> "essay"

            is AppRoute.Pronunciation -> "pronunciation"

            is AppRoute.Call -> "call"

            is AppRoute.Conversation -> "conversation"

            is AppRoute.Explain -> "explain"

            is AppRoute.PlanLink -> "plan-link"

            AppRoute.Login -> "login"

            is AppRoute.MissionDone -> "mission-done"

            is AppRoute.WebPage -> path.trimStart('/').substringBefore('#').substringBefore('/')
        }
