package com.zoonk.android.feature.session

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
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
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.feature.warmup.WARM_UP_ID
import com.zoonk.android.feature.warmup.WarmUpStore
import com.zoonk.android.feature.warmup.beekeepingDeck
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Generation
import com.zoonk.api.models.LessonGenerationStatus
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockLesson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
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
 * `./gradlew :feature:today:testDebugUnitTest --tests '*NextStopWarmUpScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 * The card under the writing progress, a guess, then the lesson written while the learner reads the answer.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class NextStopWarmUpScreenshots {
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
    fun bookWithWorkMeanwhile() = capture("book-meanwhile", fold = true, alternative = MEANWHILE, stop = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compactWithWorkMeanwhile() = capture("compact-meanwhile", alternative = MEANWHILE, stop = true)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedWithWorkMeanwhile() = capture("expanded-meanwhile", alternative = MEANWHILE, stop = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookWithWorkMeanwhile() = capture("small-book-meanwhile", fold = true, alternative = MEANWHILE, stop = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookWithWorkMeanwhileAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("book-meanwhile-font200", fold = true, alternative = MEANWHILE, stop = true)
    }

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

    private fun captureStop(
        name: String,
        fold: Boolean = false,
    ) {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val api = FakeStudyApi()
        val viewModel =
            SessionViewModel(
                StudyOpener(api, api::writeLesson, cache, { "UTC" }),
                StudySessionStore(api, cache) { "UTC" },
                cache,
                readiness = { _, _ -> error("The lesson is written") },
                generations = { error("Nothing is written") },
            )
        val steps =
            listOf(
                step(0, status = StudyBlock.Status.COMPLETED).copy(title = "Inside the hive"),
                step(1, status = StudyBlock.Status.COMPLETED, kind = StudyBlock.Kind.REVIEW),
                step(2).copy(title = "The waggle dance", estimatedMinutes = 8L, oftenTested = true),
                step(3),
            )

        compose.setContent {
            ZoonkTheme {
                NextStop(
                    viewModel = viewModel,
                    day = day(steps = steps),
                    step = steps[2],
                    goalId = GOAL,
                    notWritten = null,
                    alternative = null,
                    refresh = {},
                    onStop = {},
                    navigator = rememberAppNavigator(),
                    warmUps = WarmUpStore({ _, _ -> beekeepingDeck() }, cache, session),
                )
            }
        }
        if (fold) compose.unfoldBook(folds) else compose.waitForIdle()
        write("next-stop-$name")
    }

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        fold: Boolean = false,
        layoutDirection: LayoutDirection = LayoutDirection.Ltr,
        alternative: DayStep? = null,
        stop: Boolean = false,
        failed: Boolean = false,
    ) {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val api = FakeStudyApi()
        var status = if (failed) LessonReadiness.Status.FAILED else LessonReadiness.Status.GENERATING
        val viewModel =
            SessionViewModel(
                StudyOpener(api, api::writeLesson, cache, { "UTC" }),
                StudySessionStore(api, cache) { "UTC" },
                cache,
                readiness = { _, _ ->
                    LessonReadiness(
                        alternative = null,
                        generationId = "run-1",
                        kind = LessonReadiness.Kind.LESSON,
                        setAside = false,
                        status = status,
                        warmUpId = UUID.fromString(WARM_UP_ID),
                    )
                },
                generations = {
                    object : GenerationSource {
                        override fun events(id: String) =
                            flow {
                                emit(GenerationEvent(at = 0, status = "completed", step = "planLesson"))
                                emit(GenerationEvent(at = 6_000, status = if (failed) "failed" else "started", step = "writeLesson"))
                                awaitCancellation()
                            }

                        override suspend fun status(id: String) = if (failed) Generation.Status.FAILED else Generation.Status.RUNNING
                    }
                },
            )
        val warmUps = WarmUpStore({ _, _ -> beekeepingDeck() }, cache, session)
        kotlinx.coroutines.runBlocking { warmUps.decks[WARM_UP_ID].prepare() }
        val snapshot = StudyBlockLesson(setAside = false, status = LessonGenerationStatus.entries.first { it.value == status.value })
        var shown by mutableStateOf(
            step(0, screen = StudyBlock.Screen.SESSION, lessonId = LESSON, lesson = snapshot).copy(title = "Inside the hive"),
        )

        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                CompositionLocalProvider(LocalLayoutDirection provides layoutDirection) {
                    NextStop(
                        viewModel = viewModel,
                        day = day(steps = listOf(shown, step(1).copy(title = "The waggle dance"))),
                        step = shown,
                        goalId = GOAL,
                        notWritten = null,
                        alternative = alternative,
                        refresh = { shown = shown.copy(screen = StudyBlock.Screen.LESSON) },
                        onStop = if (stop) ({}) else null,
                        navigator = rememberAppNavigator(),
                        warmUps = warmUps,
                    )
                }
            }
        }

        compose.mainClock.advanceTimeBy(1_000)
        if (fold) compose.unfoldBook(folds) else compose.waitForIdle()
        write("first-lesson-wait-$name")
        if (failed) return
        compose.onNodeWithText(appString(R.string.warm_up_play_quiz)).tapForRender()
        compose.waitForIdle()
        write("first-lesson-wait-quiz-$name")
        compose.onNodeWithText("To put the bees to sleep").performScrollTo().tapForRender()
        compose.waitForIdle()
        write("first-lesson-wait-guessed-$name")
        status = LessonReadiness.Status.READY
        compose.mainClock.advanceTimeBy(5_000)
        compose.waitForIdle()
        write("first-lesson-wait-ready-$name")
    }

    private fun write(name: String) {
        val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }

    private companion object {
        val LESSON: UUID = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2f00")
        val MEANWHILE = step(2, kind = StudyBlock.Kind.PRACTICE).copy(title = "Pollen and nectar")
    }
}
