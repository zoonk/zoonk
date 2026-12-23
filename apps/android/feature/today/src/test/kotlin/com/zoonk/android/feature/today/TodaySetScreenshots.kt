package com.zoonk.android.feature.today

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.StopSkipViewModel
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.feature.session.goalNextJson
import com.zoonk.android.feature.session.todayJson
import com.zoonk.android.feature.session.todayRead
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.LearnerSummaryCompany
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.JsonObject
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Today in each state core's fixtures hold, only on demand:
 * `./gradlew :feature:today:testDebugUnitTest --tests '*TodaySetScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TodaySetScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private val states: List<Pair<String, State>> =
        listOf(
            "first-block" to State("first-day"),
            "mid-block" to State("mid-block"),
            "company" to State("mid-block", company = true),
            "review-next" to State("mid-block", next = "review-next"),
            "mistakes-next" to State("mid-block", next = "mistakes-next"),
            "mistakes-under-way" to State("mid-block", next = "mistakes-under-way"),
            "under-way" to State("mid-block", next = "lesson-under-way"),
            "lesson-held" to State("mid-block", next = "lesson-held"),
            "being-written" to State("mid-block", next = "lesson-being-written"),
            "rebuild-limit" to State("mid-block", rebuild = "limitReached"),
            "rebuild-sign-up" to State("mid-block", rebuild = "signUpRequired"),
            "long-task" to State("mock-next"),
            "dated-mock" to State("mock-next", next = "dated-mock"),
            "dated-mock-preparing" to State("mock-next", next = "dated-mock-preparing"),
            "dated-mock-finished" to State("mock-next", next = "dated-mock-finished"),
            "test" to State("mock-next", next = "test-next"),
            "exam-last-30-days" to State("mock-next", next = "review-next", exam = true),
            "exam-eve" to State("mock-next", next = "first-block", eve = true),
            "exam-over" to State("mock-next", next = "first-block", examOver = true),
            "preparing" to State("preparing", missions = true),
            "preparing-writing" to State("preparing", next = "preparing-writing", missions = true),
            "mistakes-preparing" to State("preparing", next = "preparing", missions = true, mistakes = true),
            "finished-level" to State("finished", next = "finished-level"),
            "finished-aim" to State("finished", next = "finished-aim"),
            "finished-related" to State("finished", next = "finished-related"),
            "finished" to State("finished", next = "finished"),
        )

    private class State(
        val today: String,
        val next: String? = null,
        val exam: Boolean = false,
        val eve: Boolean = false,
        val examOver: Boolean = false,
        val rebuild: String? = null,
        /** Core's scenario has none; the day's missions stay on Today while lessons are prepared. */
        val missions: Boolean = false,
        /** The stage's mistakes over the wait for its lessons, which no scenario of core's holds. */
        val mistakes: Boolean = false,
        /** A company's plan past its month's limit, with something new from a brand the learner follows. */
        val company: Boolean = false,
    ) {
        fun read(): TodayRead.Day {
            val overrides =
                listOfNotNull(
                    next?.let { name ->
                        "next" to
                            goalNextJson(name).let { if (exam) withExam(it) else it }.let { if (mistakes) withMistakes(it) else it }
                    },
                    ("missions" to todayJson("mid-block").getValue("missions")).takeIf { missions },
                    ("exam" to fixture("exam-moment", "examName" to "CGU")).takeIf { eve },
                    ("notice" to "exam").takeIf { eve },
                    ("examOver" to true).takeIf { examOver },
                    ("notice" to "rebuild").takeIf { rebuild != null },
                    rebuild?.let { "rebuild" to it },
                )
            return todayRead(today, *overrides.toTypedArray())
        }

        private fun withExam(next: JsonObject) = JsonObject(next + ("exam" to goalNextJson("mock-next").getValue("exam")))

        private fun withMistakes(next: JsonObject) = JsonObject(next + ("mistakes" to goalNextJson("mistakes-next").getValue("mistakes")))
    }

    @Test
    @Config(qualifiers = "w390dp-h844dp-xhdpi")
    fun phone() = captureAll("phone")

    @Test
    @Config(qualifiers = "w390dp-h844dp-night-xhdpi")
    fun dark() = captureAll("dark")

    @Test
    @Config(qualifiers = "w360dp-h800dp-xhdpi", fontScale = 2f)
    fun largeText() = captureAll("font200")

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun medium() = captureAll("medium")

    @Test
    @Config(qualifiers = "w852dp-h1000dp-xhdpi")
    fun openBook() = captureAll("open-book", book = true)

    @Test
    @Config(qualifiers = "w1024dp-h1366dp-mdpi")
    fun tablet() = captureAll("tablet")

    @Test
    @Config(qualifiers = "w390dp-h844dp-xhdpi")
    fun sheets() {
        show { state("mid-block") }
        compose.onNodeWithText(appPlural(R.plurals.story_days_this_week, 3, 3)).tapForRender()
        compose.waitForIdle()
        write("week-sheet-phone", dialog = true)
    }

    @Test
    @Config(qualifiers = "w390dp-h844dp-xhdpi")
    fun missions() {
        show { state("mid-block") }
        compose.onNodeWithText(appString(R.string.today_missions_row)).tapForRender()
        compose.waitForIdle()
        write("missions-sheet-phone", dialog = true)
    }

    private fun state(name: String) = states.first { it.first == name }.second

    private fun captureAll(
        size: String,
        book: Boolean = false,
    ) {
        val shown = mutableIntStateOf(0)
        show { states[shown.intValue].second }
        if (book) compose.unfoldBook(folds)
        states.forEachIndexed { index, (name, _) ->
            compose.runOnIdle { shown.intValue = index }
            compose.waitForIdle()
            write("today-$name-$size")
        }
    }

    private fun show(state: () -> State) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), scope)
        val store = TodayStore(FakeTodayApi(emptyList()), cache, scope, { "UTC" })
        val viewModel = todayViewModel(cache, store)
        val skips = StopSkipViewModel(GoalStopStore(FakeGoalStopApi(), cache, store) { "UTC" }, EventTracker {})
        compose.setContent {
            val shown = state()
            ZoonkTheme {
                Surface(Modifier.fillMaxSize()) {
                    key(shown) {
                        TodayGoalPage(
                            shown.read(),
                            store.today,
                            switching = false,
                            viewModel,
                            skips,
                            rememberAppNavigator(),
                            PaddingValues(),
                            BuddyLook(),
                            buddyName = "Zu",
                            AppSnackbars(),
                            { false },
                            {},
                            openStep = {},
                            practice = {
                                TodayPracticeRows(true, null, false, lessons = true) {}
                            },
                            company = COMPANY.takeIf { shown.company },
                            news = NEWS.takeIf { shown.company },
                        )
                    }
                }
            }
        }
        compose.waitForIdle()
    }

    private fun write(
        name: String,
        dialog: Boolean = false,
    ) {
        val node = if (dialog) compose.onNode(isDialog()) else compose.onNode(isRoot())
        writeRender(File(folder, "$name.png"), node.captureRender().asAndroidBitmap())
    }
}

private val COMPANY = LearnerSummaryCompany("#0f766e", 1798761600000, null, "Halden Bikes", "halden-bikes")

private val NEWS: FollowedBrand =
    ApiJson.decodeFromString(
        """{"color":"#4f46e5","id":"00000000-0000-4000-8000-0000000000b2","kind":"company","line":null,"logo":null,"name":"Kite Calendar",
        "slug":"kite-calendar","isNew":true,"news":{"courseId":null,"courseSlug":null,"publishedAt":"2026-12-20T10:00:00.000Z","title":"Share one booking page with your team"},"productNames":[]}""",
    )
