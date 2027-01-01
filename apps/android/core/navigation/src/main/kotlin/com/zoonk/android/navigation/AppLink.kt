package com.zoonk.android.navigation

import com.zoonk.android.data.AppleCallback
import java.net.URI
import java.net.URISyntaxException
import java.net.URLDecoder
import java.util.Locale
import java.util.UUID

/** Main's URLs as routes: App Links, and the paths the app's own content links (a buddy answer's `/session?block=…`). */
object AppLink {
    const val BLOG_URL = "https://blog.zoonk.com"
    const val SITE_URL = "https://www.zoonk.com"

    /** Must match the API's `APP_LINK_URL`, where its `/auth/apple/android` sends Apple sign-in back. */
    const val APPLE_RETURN_HOST = "www.zoonk.com"
    const val APPLE_RETURN_PATH = "/auth/apple"

    private val hosts = setOf("zoonk.com", "www.zoonk.com")

    private val uuid = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")

    /** Main's languages in the order it lists them, which the app's translations match. */
    val languages = setOf("en", "es", "pt", "fr", "de", "it", "ja", "ko", "tr", "pl")

    /**
     * The route for one of main's pages: a `zoonk.com` URL or a path on it (`/pt/plan`), or null
     * when the app has no place for it (main's catalog pages by slug, the API's own pages). Query
     * parameters the app doesn't read are ignored, as main's pages ignore unknown ones.
     */
    fun parse(url: String): AppRoute? {
        val uri =
            try {
                URI(url)
            } catch (_: URISyntaxException) {
                return null
            }

        val isMainUrl = uri.scheme in setOf("https", "http") && uri.host?.lowercase() in hosts
        val isPath = uri.scheme == null && uri.rawAuthority == null && uri.rawPath.orEmpty().startsWith("/")

        if (!isMainUrl && !isPath) {
            return null
        }

        return try {
            val segments =
                uri.rawPath
                    .orEmpty()
                    .split('/')
                    .filter(String::isNotEmpty)
                    .map(::decodeSegment)
            val path = if (segments.firstOrNull() in languages) segments.drop(1) else segments
            route(path, query(uri.rawQuery), uri.rawFragment?.let(::decodeSegment)?.takeIf(String::isNotEmpty))
        } catch (_: IllegalArgumentException) {
            null
        }
    }

    fun appleCallback(url: String): AppleCallback? =
        try {
            val uri = URI(url)
            if (uri.scheme != "https" || uri.host != APPLE_RETURN_HOST || uri.path != APPLE_RETURN_PATH ||
                uri.port != -1 || uri.rawUserInfo != null
            ) {
                null
            } else {
                val fields = query(uri.rawFragment)
                fields["state"]?.let {
                    AppleCallback(it, fields["code"], fields["id_token"], fields["user"], fields["error"])
                }
            }
        } catch (_: IllegalArgumentException) {
            null
        } catch (_: URISyntaxException) {
            null
        }

    fun webUrl(
        page: AppRoute.WebPage,
        language: String,
    ): String = if (page == AppRoute.Blog) BLOG_URL else webUrl(page.path, language)

    fun shareUrl(path: String): String = "$SITE_URL$path"

    /** One of main's pages by its [path] without the language, in [language] when main has it. */
    fun webUrl(
        path: String,
        language: String,
    ): String {
        val prefix = if (language in languages) "/$language" else ""
        return "$SITE_URL$prefix$path"
    }

    private fun route(
        path: List<String>,
        query: Map<String, String>,
        fragment: String?,
    ): AppRoute? {
        val session = query["session"]
        if (path.firstOrNull() == "page") return personPage(null, path.drop(1), query["do"])
        path.firstOrNull()?.takeIf { it.startsWith('@') && it.length > 1 }?.let { name ->
            // A name is kept in small letters, whatever case a printed or typed address has.
            return personPage(name.drop(1).lowercase(Locale.ROOT), path.drop(1), step = null)
        }

        val (first, second, third) = path + List(maxOf(0, 3 - path.size)) { "" }

        return when (path.size) {
            0 -> {
                AppRoute.Learn
            }

            1 -> {
                when (first) {
                    "today", "learn" -> {
                        query["stage"]?.toLongOrNull()?.takeIf { it > 0 }?.let { AppRoute.Stage(it) } ?: AppRoute.Learn
                    }

                    "practice" -> {
                        AppRoute.Practice
                    }

                    "plan" -> {
                        AppRoute.Plan(focus = query["focus"], focusGoalId = query["goal"].takeIf { query["focus"] == "choose" })
                    }

                    "buddy" -> {
                        AppRoute.Buddy(ask = query["ask"])
                    }

                    "collection" -> {
                        AppRoute.Collection
                    }

                    "exam" -> {
                        AppRoute.Exam(
                            when (query["section"]) {
                                "speaking" -> AppRoute.Exam.Section.Speaking
                                "result" -> AppRoute.Exam.Section.Result
                                else -> null
                            },
                        )
                    }

                    "mind-maps" -> {
                        AppRoute.MindMaps(subject = fragment)
                    }

                    "brands", "following" -> {
                        AppRoute.Brands
                    }

                    "mistakes" -> {
                        AppRoute.Mistakes
                    }

                    "lessons" -> {
                        AppRoute.Lessons(saved = query["tab"] == "saved")
                    }

                    "saved-lessons" -> {
                        AppRoute.Lessons(saved = true)
                    }

                    "completed-lessons" -> {
                        AppRoute.Lessons()
                    }

                    "certificates" -> {
                        AppRoute.Certificates
                    }

                    "call" -> {
                        val kind = query["kind"] ?: return null
                        val goal = query["goalId"]
                        val chapter = query["chapterId"]
                        val scenario = query["scenarioId"]
                        if (listOfNotNull(goal, chapter, scenario).any { !uuid.matches(it) }) return null
                        if (kind != "practice" && goal == null) return null
                        when (kind) {
                            "practice" -> AppRoute.Call(kind, goal, chapter ?: return null)
                            "personal" -> AppRoute.Call(kind, goal, scenarioId = scenario)
                            "speakingMock" -> AppRoute.Call(kind, goal)
                            "examSpeaking" -> AppRoute.Call(kind, goal, task = query["task"] ?: return null)
                            else -> null
                        }
                    }

                    "speaking" -> {
                        AppRoute.Speaking
                    }

                    "settings" -> {
                        AppRoute.Settings
                    }

                    "profile" -> {
                        AppRoute.Profile
                    }

                    "subscription", "pricing" -> {
                        AppRoute.Subscription
                    }

                    "support" -> {
                        AppRoute.Help
                    }

                    "stats" -> {
                        AppRoute.Statistics
                    }

                    "level" -> {
                        AppRoute.StatsLevel
                    }

                    "energy" -> {
                        AppRoute.StatsEnergy
                    }

                    "activity" -> {
                        AppRoute.StatsActivity
                    }

                    "score" -> {
                        AppRoute.StatsScore
                    }

                    "patterns" -> {
                        AppRoute.StatsPatterns
                    }

                    "courses" -> {
                        AppRoute.Catalog()
                    }

                    "start" -> {
                        AppRoute.StartGoal(goal = query["goal"], planId = query["plan"], draftId = query["draft"])
                    }

                    "session" -> {
                        AppRoute.Session(
                            goalId = query["goal"],
                            stopKey = query["stop"],
                            blockId = query["block"],
                            sessionId = query["session"],
                        )
                    }

                    "focus-test" -> {
                        AppRoute.FocusTest(goalId = query["goal"])
                    }

                    "placement-test" -> {
                        AppRoute.PlacementTest(goalId = query["goal"])
                    }

                    "skill-test" -> {
                        AppRoute.SkillTest(
                            courseId = query["course"],
                            targetLanguage = query["language"],
                            level = query["level"],
                            profileSkillId = query["skill"],
                            run = query["run"],
                        )
                    }

                    "level-test" -> {
                        AppRoute.LevelTest(goalId = query["goal"], testOut = query["testOut"] == "1")
                    }

                    "pronunciation" -> {
                        AppRoute.Pronunciation(goalId = query["goal"])
                    }

                    "login" -> {
                        AppRoute.Login
                    }

                    "privacy" -> {
                        AppRoute.Privacy
                    }

                    "terms" -> {
                        AppRoute.Terms
                    }

                    "blog" -> {
                        AppRoute.Blog
                    }

                    else -> {
                        null
                    }
                }
            }

            2 -> {
                when (first) {
                    "plan" -> {
                        AppRoute.Subject(subjectKey = second)
                    }

                    "buddy" -> {
                        buddyPage(second, ask = query["ask"])
                    }

                    "mock" -> {
                        if (second == "new") AppRoute.MockChooser else AppRoute.Mock(second, session)
                    }

                    "mistakes" -> {
                        if (second ==
                            "practice"
                        ) {
                            AppRoute.MistakePractice(query["skill"], query["blockId"], query["mockId"])
                        } else {
                            null
                        }
                    }

                    "settings" -> {
                        settingsPage(second)
                    }

                    // Each currency's pricing page becomes the in-app offer with Play's prices.
                    "pricing" -> {
                        AppRoute.Subscription
                    }

                    "courses" -> {
                        AppRoute.Catalog(category = second)
                    }

                    "start" -> {
                        AppRoute.GoalSetup(goalId = second, tailor = query["tailor"] == "true")
                    }

                    "learn" -> {
                        val blockId = query["block"]
                        if (blockId == null && listOf("goal", "day", "ref", "stop").any { it in query }) {
                            null
                        } else {
                            AppRoute.Lesson(
                                second,
                                sessionId = session,
                                firstAnswer = query["answer"],
                                blockId = blockId,
                                tried = query["from"]?.let(::triedFrom),
                            )
                        }
                    }

                    "pattern" -> {
                        AppRoute.Mistakes
                    }

                    "skill-test" -> {
                        AppRoute.SkillTest(skillTestId = second)
                    }

                    "test-out" -> {
                        AppRoute.TestOut(testOutId = second, sessionId = session)
                    }

                    "challenge" -> {
                        AppRoute.Challenge(planItemId = second, sessionId = session)
                    }

                    "checkpoint" -> {
                        AppRoute.Checkpoint(blockId = second, sessionId = session)
                    }

                    // What stood before the question is the learner's own tap's answer, never a link's: a link starts nothing.
                    "essay" -> {
                        AppRoute.Essay(blockId = second)
                    }

                    "conversation" -> {
                        AppRoute.Conversation(conversationId = second, mock = query["mock"])
                    }

                    "explain" -> {
                        AppRoute.Explain(goalId = second)
                    }

                    "plan-link" -> {
                        AppRoute.PlanLink(planId = second)
                    }

                    "b" -> {
                        AppRoute.Brand(slug = second)
                    }

                    "c" -> {
                        AppRoute.Certificate(code = second)
                    }

                    "map" -> {
                        AppRoute.PublicMindMap(slug = second)
                    }

                    "m" -> {
                        AppRoute.SharedMindMap(code = second)
                    }

                    "speaking" -> {
                        when (second) {
                            "calls" -> AppRoute.YourCalls
                            "exam" -> AppRoute.SpeakingExam
                            else -> null
                        }
                    }

                    "mind-maps" -> {
                        when {
                            // Main's study page reads the active goal's maps, which the Mind maps page studies.
                            second == "study" -> AppRoute.MindMaps()

                            uuid.matches(second) -> AppRoute.OwnMindMap(mindMapId = second.lowercase())

                            else -> null
                        }
                    }

                    else -> {
                        null
                    }
                }
            }

            3 -> {
                when {
                    first == "b" -> {
                        BrandTab.entries.find { it.path == third }?.let { AppRoute.Brand(slug = second, tab = it) }
                    }

                    first == "settings" && second == "about-you" -> {
                        AppRoute.ProfileQuestionEdit(third)
                    }

                    first == "essay" && second == "answers" -> {
                        AppRoute.WritingAnswer(attemptId = third)
                    }

                    first == "content" && second == "chapters" -> {
                        AppRoute.Chapter(chapterId = third)
                    }

                    first == "content" && second == "units" -> {
                        AppRoute.LanguageUnit(chapterId = third)
                    }

                    first == "start" && second == "course" -> {
                        AppRoute.CourseStart(courseId = third, chapterId = query["chapter"], job = query["job"])
                    }

                    else -> {
                        null
                    }
                }
            }

            4 -> {
                when (third.takeIf { first == "b" }) {
                    "courses" -> AppRoute.BrandSeries(brandSlug = second, slug = path[3])
                    "lessons" -> AppRoute.CompanyLesson(brandSlug = second, courseSlug = path[3])
                    "jobs" -> AppRoute.Job(brandSlug = second, slug = path[3])
                    "products" -> AppRoute.Product(brandSlug = second, slug = path[3])
                    "topics" -> AppRoute.Brand(slug = second, topic = path[3])
                    else -> null
                }
            }

            5 -> {
                when (third.takeIf { first == "b" }) {
                    "lessons" -> {
                        path[4].toIntOrNull()?.takeIf { it > 0 }?.let {
                            AppRoute.CompanyLesson(
                                brandSlug = second,
                                courseSlug = path[3],
                                place = it,
                            )
                        }
                    }

                    "products" -> {
                        ProductTab.entries.find { it.path == path[4] }?.let {
                            AppRoute.Product(brandSlug = second, slug = path[3], tab = it)
                        }
                    }

                    else -> {
                        null
                    }
                }
            }

            else -> {
                null
            }
        }
    }

    /** Main's `/@{username}` and what's under it, or the learner's own page at `/page`; its domain is set up on the web. */
    private fun personPage(
        username: String?,
        rest: List<String>,
        step: String?,
    ): AppRoute? {
        val tab = rest.firstOrNull()?.let { path -> PersonTab.entries.find { it.path == path } ?: return null }
        val id = rest.getOrNull(1)
        return when {
            id == null -> AppRoute.Person(username, tab, step = PageStep.entries.find { it.asked == step })
            rest.size > 2 || !uuid.matches(id) -> null
            tab == PersonTab.Projects -> AppRoute.PersonProject(username, id.lowercase(Locale.ROOT))
            tab == PersonTab.Skills -> AppRoute.Person(username, tab, skillId = id.lowercase(Locale.ROOT))
            else -> null
        }
    }

    /** Earlier questions were one page of the buddy's single conversation, which is now the tab. */
    private fun buddyPage(
        page: String,
        ask: String?,
    ): AppRoute? =
        when (page) {
            "earlier-questions" -> AppRoute.Buddy()
            "new" -> AppRoute.Buddy(ask = ask, startsNew = true)
            else -> runCatching { UUID.fromString(page) }.getOrNull()?.let { AppRoute.Buddy(conversationId = page) }
        }

    private fun settingsPage(page: String): AppRoute? =
        when (page) {
            "appearance" -> AppRoute.Preferences

            "privacy" -> AppRoute.PrivacySettings

            "reminders" -> AppRoute.Reminders

            // The last two are pages it took over, which saved links still name.
            "about-you", "how-you-learn", "memory" -> AppRoute.AboutYou

            else -> null
        }

    /** Main's `from` on a lesson to try: the home page or Start, or the wait of a goal at `/start/{goalId}`. */
    private fun triedFrom(origin: String): AppRoute.Lesson.Tried? {
        val parts = origin.split('/').filter(String::isNotEmpty)
        return when {
            parts.isEmpty() || parts == listOf("start") -> AppRoute.Lesson.Tried()
            parts.size == 2 && parts[0] == "start" -> AppRoute.Lesson.Tried(goalId = parts[1])
            else -> null
        }
    }

    /** The first value of each parameter, without empty ones (main reads `?goal=` as no goal). */
    private fun query(rawQuery: String?): Map<String, String> =
        rawQuery
            .orEmpty()
            .split('&')
            .mapNotNull { pair ->
                val (name, value) = pair.split('=', limit = 2).let { it[0] to it.getOrElse(1) { "" } }
                decodeQuery(value).takeIf(String::isNotEmpty)?.let { decodeQuery(name) to it }
            }.distinctBy { it.first }
            .toMap()

    private fun decodeQuery(value: String): String = URLDecoder.decode(value, "UTF-8")

    /** Paths keep `+` as itself; only query strings use it for a space. */
    private fun decodeSegment(segment: String): String = URLDecoder.decode(segment.replace("+", "%2B"), "UTF-8")
}
