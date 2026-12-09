package com.zoonk.android.navigation

import com.zoonk.android.data.AppleCallback
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.net.URI
import java.net.URISyntaxException
import java.net.URLDecoder
import java.util.UUID

/** Main's URLs as routes: App Links, and the paths the app's own content links (a buddy answer's `/session?block=…`). */
object AppLink {
    private fun lessonOpening(query: Map<String, String>): String? {
        if (query["block"] != null) {
            return buildJsonObject {
                put(
                    "target",
                    buildJsonObject {
                        put("kind", "block")
                        put("blockId", query.getValue("block"))
                    },
                )
            }.toString()
        }
        if (listOf("goal", "day", "ref").none { it in query }) return null
        return runCatching {
            buildJsonObject {
                put("goalId", query.getValue("goal"))
                put("shownDate", query.getValue("day"))
                put(
                    "target",
                    buildJsonObject {
                        put("kind", "ref")
                        put("ref", Json.parseToJsonElement(query.getValue("ref")))
                    },
                )
            }.toString()
        }.getOrDefault("invalid")
    }

    const val SITE_URL = "https://www.zoonk.com"

    /** Must match the API's `APP_LINK_URL`, where its `/auth/apple/android` sends Apple sign-in back. */
    const val APPLE_RETURN_HOST = "www.zoonk.com"
    const val APPLE_RETURN_PATH = "/auth/apple"

    private val hosts = setOf("zoonk.com", "www.zoonk.com")

    /** Main's languages, which the app's translations match; English pages have no prefix (`localePrefix: "as-needed"`). */
    val languages = setOf("de", "en", "es", "fr", "it", "ja", "ko", "pl", "pt", "tr")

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
    ): String = webUrl(page.path, language)

    /** One of main's pages by its [path] without the language, in [language] when main has it. */
    fun webUrl(
        path: String,
        language: String,
    ): String {
        val prefix = if (language in languages && language != "en") "/$language" else ""
        return "$SITE_URL$prefix$path"
    }

    private fun route(
        path: List<String>,
        query: Map<String, String>,
        fragment: String?,
    ): AppRoute? {
        val session = query["session"]

        val (first, second, third) = path + List(maxOf(0, 3 - path.size)) { "" }

        return when (path.size) {
            0 -> {
                AppRoute.Today
            }

            1 -> {
                when (first) {
                    "today" -> {
                        AppRoute.Today
                    }

                    "plan" -> {
                        AppRoute.Plan(focus = query["focus"])
                    }

                    "buddy" -> {
                        AppRoute.Buddy(ask = query["ask"])
                    }

                    "collection" -> {
                        AppRoute.Collection
                    }

                    "exam" -> {
                        AppRoute.Exam(speaking = query["section"] == "speaking")
                    }

                    "mind-maps" -> {
                        AppRoute.MindMaps(subject = fragment)
                    }

                    "mistakes" -> {
                        AppRoute.Mistakes
                    }

                    "saved-lessons" -> {
                        AppRoute.SavedLessons
                    }

                    "completed-lessons" -> {
                        AppRoute.CompletedLessons
                    }

                    "certificates" -> {
                        AppRoute.Certificates
                    }

                    "speaking" -> {
                        AppRoute.Speaking(task = query["task"])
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
                            blockId = query["block"],
                            goalId = query["goal"],
                            stopped = !query["stopped"].isNullOrEmpty(),
                            summaryRequested = query["summary"] == "1",
                        )
                    }

                    "logbook" -> {
                        AppRoute.Logbook
                    }

                    "focus-test" -> {
                        AppRoute.FocusTest(goalId = query["goal"])
                    }

                    "placement-test" -> {
                        AppRoute.PlacementTest(goalId = query["goal"])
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
                        AppRoute.GoalSetup(goalId = second)
                    }

                    "learn" -> {
                        AppRoute.Lesson(second, sessionId = session, firstAnswer = query["answer"], opening = lessonOpening(query))
                    }

                    "pattern" -> {
                        AppRoute.Pattern(patternId = second)
                    }

                    "test-out" -> {
                        AppRoute.TestOut(chapterId = second, sessionId = session)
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
                        AppRoute.Conversation(conversationId = second, from = query["from"], mock = query["mock"])
                    }

                    "explain" -> {
                        AppRoute.Explain(goalId = second)
                    }

                    "plan-link" -> {
                        AppRoute.PlanLink(planId = second)
                    }

                    "c" -> {
                        AppRoute.Certificate(code = second)
                    }

                    else -> {
                        null
                    }
                }
            }

            3 -> {
                when {
                    first == "settings" && second == "about-you" -> AppRoute.ProfileQuestionEdit(third)
                    first == "essay" && second == "answers" -> AppRoute.WritingAnswer(attemptId = third)
                    first == "content" && second == "chapters" -> AppRoute.Chapter(chapterId = third)
                    first == "content" && second == "units" -> AppRoute.LanguageUnit(chapterId = third)
                    first == "start" && second == "course" -> courseStart(third, query)
                    else -> null
                }
            }

            else -> {
                null
            }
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
            "memory" -> AppRoute.Memory
            "privacy" -> AppRoute.PrivacySettings
            "reminders" -> AppRoute.Reminders
            "about-you" -> AppRoute.AboutYou
            else -> null
        }

    private fun courseStart(
        courseId: String,
        query: Map<String, String>,
    ) = AppRoute.CourseStart(
        courseId = courseId,
        chapterId = query["chapter"],
        dailyMinutes = query["minutes"]?.toIntOrNull(),
    )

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
