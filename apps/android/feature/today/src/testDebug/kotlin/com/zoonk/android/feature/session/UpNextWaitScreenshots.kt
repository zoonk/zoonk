package com.zoonk.android.feature.session

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.LayoutDirection
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.feature.catalog.FakeReadyLessonApi
import com.zoonk.android.feature.catalog.ReadyLessonStore
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Generation
import com.zoonk.api.models.LessonReadiness
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.flow
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/**
 * Review screenshots of the goal's first lesson's wait on the session, reached from Today, written only on demand:
 * `./gradlew :feature:today:testDebugUnitTest --tests '*UpNextWaitScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 * The writing progress with the lessons to try under it (none for a later lesson), then the lesson written.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class UpNextWaitScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compact() = capture("compact")

    @Test
    @Config(qualifiers = "w700dp-h1200dp-xhdpi")
    fun medium() = capture("medium")

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expanded() = capture("expanded")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-night-xxhdpi")
    fun darkMoreContrast() = capture("dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun twiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("font200")
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("book", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-night-xhdpi")
    fun bookDarkMoreContrast() = capture("book-dark-more-contrast", dark = true, moreContrast = true, fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookRightToLeft() = capture("book-rtl", fold = true, layoutDirection = LayoutDirection.Rtl)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("book-font200", fold = true)
    }

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBook() = capture("small-book", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookWithWorkMeanwhile() = capture("book-meanwhile", fold = true, review = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compactWithWorkMeanwhile() = capture("compact-meanwhile", review = true)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedWithWorkMeanwhile() = capture("expanded-meanwhile", review = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookWithWorkMeanwhile() = capture("small-book-meanwhile", fold = true, review = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookWithWorkMeanwhileAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("book-meanwhile-font200", fold = true, review = true)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compactLaterLesson() = capture("later-compact", tries = false)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedLaterLesson() = capture("later-expanded", tries = false)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compactFailed() = capture("failed-compact", failed = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compactFailedAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("failed-compact-font200", failed = true)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compactStop() = captureStop("compact")

    @Test
    @Config(qualifiers = "w390dp-h844dp-xhdpi")
    fun datedMock() {
        val harness = UpNextHarness()
        compose.setContent { ZoonkTheme { harness.Screen(UpNextHarness.shown("dated-mock-preparing")) } }
        compose.waitForIdle()
        write("up-next-dated-mock")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compactStopAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureStop("compact-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedStop() = captureStop("expanded")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookStop() = captureStop("book", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookStop() = captureStop("small-book", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookStopAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureStop("book-font200", fold = true)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compactGuestWall() = captureGuestWall("compact")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedGuestWall() = captureGuestWall("expanded")

    /** A guest at the lesson cap: the next lesson stays in view, a free account away. */
    private fun captureGuestWall(name: String) {
        val harness = UpNextHarness()
        val next = studyNext("lesson-under-way")
        compose.setContent {
            ZoonkTheme { harness.Screen(ShownStop(TODAY_GOAL, next, next.next!!, limit = Limit.Reached(LimitTier.Guest))) }
        }
        compose.waitForIdle()
        write("up-next-guest-wall-$name")
    }

    private fun captureStop(
        name: String,
        fold: Boolean = false,
    ) {
        val harness = UpNextHarness()
        compose.setContent { ZoonkTheme { harness.Screen(UpNextHarness.shown("mid-block-review-later")) } }
        if (fold) compose.unfoldBook(folds) else compose.waitForIdle()
        write("up-next-$name")
    }

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        fold: Boolean = false,
        layoutDirection: LayoutDirection = LayoutDirection.Ltr,
        review: Boolean = false,
        failed: Boolean = false,
        tries: Boolean = true,
    ) {
        var status = if (failed) LessonReadiness.Status.FAILED else LessonReadiness.Status.GENERATING
        val harness =
            UpNextHarness(
                readiness = { UpNextHarness.readiness(status) },
                generations =
                    object : GenerationSource {
                        override fun events(id: String) =
                            flow {
                                emit(GenerationEvent(at = 0, status = "completed", step = "planLesson"))
                                emit(GenerationEvent(at = 6_000, status = if (failed) "failed" else "started", step = "writeLesson"))
                                awaitCancellation()
                            }

                        override suspend fun status(id: String) = if (failed) Generation.Status.FAILED else Generation.Status.RUNNING
                    },
            )
        harness.lessons = TryLessons(ReadyLessonStore(FakeReadyLessonApi(), harness.cache, harness.signIn), play = {}).takeIf { tries }
        val next = studyNext("lesson-being-written").let { if (review) UpNextHarness.withReview(it) else it }

        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                CompositionLocalProvider(LocalLayoutDirection provides layoutDirection) {
                    harness.Screen(UpNextHarness.shown("lesson-being-written", next))
                }
            }
        }

        compose.mainClock.advanceTimeBy(1_000)
        if (fold) compose.unfoldBook(folds) else compose.waitForIdle()
        write("lesson-wait-$name")
        if (failed) return
        status = LessonReadiness.Status.READY
        compose.mainClock.advanceTimeBy(5_000)
        compose.waitForIdle()
        write("lesson-wait-ready-$name")
    }

    private fun write(name: String) {
        val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }
}
