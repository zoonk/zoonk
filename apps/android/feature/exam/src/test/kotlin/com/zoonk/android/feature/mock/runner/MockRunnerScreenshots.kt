package com.zoonk.android.feature.mock.runner

import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.View
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.core.graphics.withTranslation
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.mock.result.SPEAKING
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.ZoneOffset
import kotlin.time.Clock
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlin.time.toJavaInstant

/** Review screenshots of the mock runner, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MockRunnerScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val shots = System.getProperty("zoonk.shots").orEmpty()

    private val now = Clock.System.now()
    private val deadline = "${now + 1.hours}"

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", shots.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("mock-phone", answered())

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("mock-phone-dark-more-contrast", answered(), dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("mock-phone-font200", answered())
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expanded() = capture("mock-expanded", answered())

    /** The question on screen and the next one both marked: the button on, two marked cells. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneMarked() = capture("mock-phone-marked", marked())

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi-keysexposed-qwerty")
    fun expandedMarkedWithKeyboard() = capture("mock-expanded-marked-keyboard", marked())

    @Test
    @Config(qualifiers = "w360dp-h740dp-night-xxhdpi")
    fun smallPhoneMarkedDark() = capture("mock-small-phone-marked-dark", marked(), dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xhdpi")
    fun phoneMarkedAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("mock-phone-marked-font200", marked())
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun answerSheet() =
        capture("mock-answer-sheet", marked()) {
            compose.onNodeWithText(appString(R.string.mock_sheet)).tapForRender()
            compose.waitForIdle()
            compose.onAllNodes(isRoot()).onLast()
        }

    /** A full-length section's sheet stops short of the top bar, so its clock stays in sight. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun longAnswerSheet() =
        capture("mock-answer-sheet-long", longSection()) {
            compose.onNodeWithText(appString(R.string.mock_sheet)).tapForRender()
            compose.waitForIdle()
            compose.onAllNodes(isRoot()).onLast()
        }

    /** The tip the first Not sure shows, in a section the learner can go back in and in one they can't. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun unsureTip() = capture("mock-unsure-tip", answered(), popup = true) { openTip() }

    @Test
    @Config(qualifiers = "w360dp-h740dp-night-xxhdpi")
    fun unsureTipForwardOnlyDark() =
        capture(
            "mock-unsure-tip-forward-only-dark",
            navigatedMock(FORWARD_ONLY, currentSection(deadline = deadline)),
            dark = true,
            popup = true,
        ) {
            openTip()
        }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xhdpi")
    fun unsureTipAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("mock-unsure-tip-font200", answered(), popup = true) { openTip() }
    }

    private fun openTip(): SemanticsNodeInteraction {
        compose.onNodeWithText(appString(R.string.mock_not_sure)).tapForRender()
        compose.waitForIdle()
        return compose.onAllNodes(isRoot()).onLast()
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun handIn() =
        capture("mock-hand-in", marked()) {
            compose.onNodeWithText(appString(R.string.mock_next)).tapForRender()
            compose.waitForIdle()
            compose.onNodeWithText(appString(R.string.mock_hand_in_section)).tapForRender()
            compose.waitForIdle()
            compose.onNode(isDialog())
        }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun timeUp() = capture("mock-time-up", runningMock(current = currentSection(deadline = "${now - 1.minutes}")))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun theBreak() = capture("mock-break", onBreak())

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun theBreakBesideItsSections() = capture("mock-break-expanded", onBreak())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun handedIn() = capture("mock-handed-in", runningMock(current = "null"))

    /** A typed answer still being graded: the same screen, its "See result" busy until the score is in. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun handedInGrading() =
        capture("mock-handed-in-grading", runningMock(current = "null", extra = """"status":"handedIn","sections":[],"settling":true"""))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun expired() = capture("mock-expired", expiredMock())

    /** Where a wrong statement cancels a right one, a statement can be left blank. */
    @Test
    fun netScoredStatements() =
        capture(
            "mock-net-statements",
            runningMock(
                current =
                    currentSection(
                        deadline = deadline,
                        questions =
                            question(
                                ITEM_ONE,
                                1,
                                "Water boils at 100 °C at sea level.",
                                emptyList(),
                                "trueFalse",
                                wrongPenalty = 0.25,
                            ),
                        questionTotal = 1,
                    ),
                extra = """"scoring":"net"""",
            ),
        )

    @Test
    @Config(qualifiers = BOOK)
    fun bookQuestion() = capture("mock-book-question", answered(), unfolded = true)

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxyQuestion() = capture("mock-galaxy-question", answered(), unfolded = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookTimeUp() = capture("mock-book-time-up", timedOut(), unfolded = true, shows = TIME_UP)

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxyTimeUp() = capture("mock-galaxy-time-up", timedOut(), unfolded = true, shows = TIME_UP)

    @Test
    @Config(qualifiers = BOOK)
    fun bookHandedIn() = capture("mock-book-handed-in", runningMock(current = "null"), unfolded = true)

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxyHandedIn() = capture("mock-galaxy-handed-in", runningMock(current = "null"), unfolded = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookExpired() = capture("mock-book-expired", expiredMock(), unfolded = true)

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxyExpired() = capture("mock-galaxy-expired", expiredMock(), unfolded = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookBreakOneSection() = capture("mock-book-break-one-section", onBreakBeforeOneSection(), unfolded = true)

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxyBreakOneSection() = capture("mock-galaxy-break-one-section", onBreakBeforeOneSection(), unfolded = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookBreakBesideItsSections() = capture("mock-book-break-sections", onBreak(), unfolded = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookSpeakingIntro() = capture("mock-book-speaking-intro", speakingSection(paper = "null"), unfolded = true)

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxySpeakingIntro() = capture("mock-galaxy-speaking-intro", speakingSection(paper = "null"), unfolded = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookSpeakingTasks() = capture("mock-book-speaking-tasks", speakingSection(), unfolded = true)

    @Test
    @Config(qualifiers = GALAXY)
    fun galaxySpeakingTasks() = capture("mock-galaxy-speaking-tasks", speakingSection(), unfolded = true)

    @Test
    @Config(qualifiers = BOOK_NIGHT)
    fun bookExpiredDarkMoreContrast() =
        capture("mock-book-expired-dark-more-contrast", expiredMock(), dark = true, moreContrast = true, unfolded = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookExpiredAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("mock-book-expired-font200", expiredMock(), unfolded = true)
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookExpiredRightToLeft() = capture("mock-book-expired-rtl", expiredMock(), unfolded = true, layoutDirection = LayoutDirection.Rtl)

    @Test
    @Config(qualifiers = MEDIUM)
    fun mediumExpired() = capture("mock-medium-expired", expiredMock())

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedExpired() = capture("mock-expanded-expired", expiredMock())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneSpeakingTasks() = capture("mock-phone-speaking-tasks", speakingSection())

    @Test
    @Config(qualifiers = MEDIUM)
    fun mediumSpeakingTasks() = capture("mock-medium-speaking-tasks", speakingSection())

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedSpeakingTasks() = capture("mock-expanded-speaking-tasks", speakingSection())

    @Test
    @Config(qualifiers = BOOK)
    fun bookSpeakingTasksAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("mock-book-speaking-tasks-font200", speakingSection(), unfolded = true)
    }

    @Test
    @Config(qualifiers = BOOK)
    fun bookSpeakingTasksRightToLeft() =
        capture("mock-book-speaking-tasks-rtl", speakingSection(), unfolded = true, layoutDirection = LayoutDirection.Rtl)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneOnPace() = capture("mock-phone-on-pace", paced(answered = 6))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneSpeedUp() = capture("mock-phone-speed-up", paced(answered = 2))

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneSpeedUpDark() = capture("mock-phone-speed-up-dark", paced(answered = 2), dark = true)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedSpeedUp() = capture("mock-expanded-speed-up", paced(answered = 2))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneSpeedUpRightToLeft() = capture("mock-phone-speed-up-rtl", paced(answered = 2), layoutDirection = LayoutDirection.Rtl)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xhdpi")
    fun phoneSpeedUpAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("mock-phone-speed-up-font200", paced(answered = 2))
    }

    private fun paced(answered: Int): com.zoonk.api.models.MockExam {
        val items = (0 until 10).map { "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1c%02d".format(it) }
        val pace = """{"essaySeconds":0,"questionSeconds":120,"startedAt":"${now - 10.minutes}"}"""
        return runningMock(
            current =
                currentSection(
                    deadline = deadline,
                    questions = items.mapIndexed { index, item -> question(item, index + 1, "What is $index + 1?") }.joinToString(","),
                    drafts =
                        items.take(answered).joinToString(",") {
                            """{"answer":{"selectedIndex":0},"durationMs":120000,"flagged":false,"itemId":"$it"}"""
                        },
                    questionTotal = 10,
                    resume = answered,
                    pace = pace,
                ),
        )
    }

    private fun longSection(): com.zoonk.api.models.MockExam {
        val items = (0 until LONG_SECTION).map { "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1d%02d".format(it) }
        return runningMock(
            current =
                currentSection(
                    deadline = deadline,
                    questions = items.mapIndexed { index, item -> question(item, index + 1, "What is $index + 1?") }.joinToString(","),
                    questionTotal = LONG_SECTION,
                ),
        )
    }

    private fun expiredMock() = runningMock(extra = """"status":"expired"""")

    private fun timedOut() = runningMock(current = currentSection(deadline = "${now - 1.minutes}"))

    /** A break after the first section, the last one ahead: no sections aside. */
    private fun onBreakBeforeOneSection() =
        runningMock(
            current = "null",
            extra =
                """"breakUntil":"${now + 9.minutes}",
                "sections":[{"breakAfterMinutes":null,"colorKey":"languages","essays":0,"index":0,"minutes":30,"name":"Languages","navigation":null,"questions":1,"status":"current","tools":"Pen and paper"}]""",
        )

    /** A speaking section, its second task still to do; with [paper] `null`, before it starts. */
    private fun speakingSection(paper: String = SPEAKING.replaceFirst("\"completed\"}]}", "\"ready\"}]}")) =
        runningMock(
            current = currentSection(questions = "", deadline = deadline, kind = "\"speaking\""),
            extra =
                """
                "speaking":$paper,
                "sections":[{"breakAfterMinutes":null,"colorKey":"languages","essays":0,"index":0,"minutes":60,"name":"Spanish speaking",
                  "navigation":null,"questions":0,"status":"current","tools":null}]
                """.trimIndent(),
        )

    private fun onBreak() = runningMock(current = "null", extra = """"breakUntil":"${now + 9.minutes}"""")

    /** The first question answered and the second marked not sure, from the drafts the server kept. */
    private fun answered() =
        runningMock(
            current =
                currentSection(
                    deadline = deadline,
                    drafts =
                        """{"answer":{"selectedIndex":0},"durationMs":4000,"flagged":false,"itemId":"$ITEM_ONE"},
                        {"answer":null,"durationMs":2000,"flagged":true,"itemId":"$ITEM_TWO"}""",
                ),
        )

    /** The first question answered and the second left blank, both marked as not sure. */
    private fun marked() =
        runningMock(
            current =
                currentSection(
                    deadline = deadline,
                    drafts =
                        """{"answer":{"selectedIndex":0},"durationMs":4000,"flagged":true,"itemId":"$ITEM_ONE"},
                        {"answer":null,"durationMs":2000,"flagged":true,"itemId":"$ITEM_TWO"}""",
                ),
        )

    private fun capture(
        name: String,
        mock: com.zoonk.api.models.MockExam,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        unfolded: Boolean = false,
        layoutDirection: LayoutDirection = LayoutDirection.Ltr,
        shows: String? = null,
        popup: Boolean = false,
        open: (() -> SemanticsNodeInteraction)? = null,
    ) {
        val api = FakeMockRunApi(mock)
        compose.setContent {
            val context = LocalContext.current
            val app = remember { AppContainer.preview(context) }
            val scope = remember { CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate) }
            val store =
                remember {
                    MockRunStore(
                        api,
                        AppCache(FakeSession(AuthenticatedSession("ana", "token", "local")), scope),
                        DraftStore(folder.root, scope),
                    ) {
                        "UTC"
                    }
                }
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                CompositionLocalProvider(
                    LocalClock provides java.time.Clock.fixed(now.toJavaInstant(), ZoneOffset.UTC),
                    LocalLayoutDirection provides layoutDirection,
                ) {
                    Surface { MockScreen(AppRoute.Mock(RUN_BLOCK), app, rememberAppNavigator(), store) }
                }
            }
        }
        compose.waitForIdle()
        // A fold published before the screen it waits for appears never reaches that screen.
        shows?.let { text -> compose.waitUntil { compose.onAllNodesWithText(text).fetchSemanticsNodes().isNotEmpty() } }
        if (unfolded) compose.unfoldBook(folds)
        val node = open?.invoke() ?: compose.onRoot()
        write(name, if (popup) pageWithPopups() else node.captureRender().asAndroidBitmap())
    }

    /**
     * The page with the popups over it where they're placed. A popup is a window of its own, and Robolectric's copy of
     * it is the page behind, so each popup's root is drawn onto the page at its window's place. Shadows don't draw.
     */
    private fun pageWithPopups(): Bitmap {
        val page =
            compose
                .onAllNodes(isRoot())
                .onFirst()
                .captureRender()
                .asAndroidBitmap()
                .copy(Bitmap.Config.ARGB_8888, true)
        val global = Class.forName("android.view.WindowManagerGlobal").getMethod("getInstance").invoke(null)

        fun windows(field: String) =
            global.javaClass
                .getDeclaredField(field)
                .apply { isAccessible = true }
                .get(global) as List<*>
        val canvas = Canvas(page)
        windows("mViews").zip(windows("mParams")).drop(1).forEach { (view, params) ->
            params as WindowManager.LayoutParams
            canvas.withTranslation(params.x.toFloat(), params.y.toFloat()) { (view as View).draw(this) }
        }
        return page
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(shots, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }

    private companion object {
        const val BOOK = "w852dp-h883dp-xhdpi"
        const val GALAXY = "w707dp-h823dp-xhdpi"
        const val BOOK_NIGHT = "w852dp-h883dp-night-xhdpi"
        const val MEDIUM = "w700dp-h840dp-xhdpi"
        val TIME_UP get() = appString(R.string.mock_time_up)
    }
}

private const val LONG_SECTION = 90
