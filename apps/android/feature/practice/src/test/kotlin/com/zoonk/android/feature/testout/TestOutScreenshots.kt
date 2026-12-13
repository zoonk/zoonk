package com.zoonk.android.feature.testout

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.feature.placementtest.TestStop
import com.zoonk.android.feature.placementtest.TestWaysOut
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.practice.UndoState
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Generation
import com.zoonk.api.models.MistakePatternPracticeResultReached
import com.zoonk.api.models.StartTestOut200Response
import com.zoonk.api.models.TestOut
import com.zoonk.api.models.TestOutAnswerInput
import com.zoonk.api.models.TestOutCelebration
import com.zoonk.api.models.TestOutResult
import com.zoonk.api.models.TrueFalseLabels
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.emptyFlow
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
 * Review screenshots of the test-out, written only on demand:
 * `./gradlew :feature:practice:testDebugUnitTest --tests '*TestOutScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TestOutScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private val questions =
        listOf(
            Question(
                "00000000-0000-4000-8000-000000000001",
                QuestionFormat.MultipleChoice,
                "Uma camiseta de R$80 está com 25% de desconto. Quanto você paga?",
                listOf("R$20", "R$55", "R$60", "R$64"),
            ),
            Question("00000000-0000-4000-8000-000000000002", QuestionFormat.MultipleChoice, "Q2", listOf("a", "b")),
            Question("00000000-0000-4000-8000-000000000003", QuestionFormat.MultipleChoice, "Q3", listOf("a", "b")),
        )

    private fun viewModel(
        passed: Boolean = true,
        stopped: Boolean = false,
        saved: Int = 0,
    ): TestOutViewModel {
        val sittingId = UUID.randomUUID()

        fun sitting(
            result: TestOutResult? = null,
            answered: Int = 0,
        ) = TestOut(
            answered = answered.toLong(),
            celebration =
                result?.let {
                    TestOutCelebration(null, emptyList(), MistakePatternPracticeResultReached(energy = 64, level = null), null)
                },
            chapterId = null,
            chapterTitle = null,
            generationId = null,
            id = sittingId,
            lessonsAhead = 4,
            level = null,
            questions = emptyList(),
            result = result,
            targetLanguage = null,
            total = 3,
            trueFalseLabels = TrueFalseLabels.TRUE_FALSE,
        )
        val api =
            object : TestOutApi {
                override suspend fun start(
                    session: AuthenticatedSession,
                    goalId: UUID,
                    subject: TestOutSubject,
                ): StartTestOut200Response = error("Not used")

                override suspend fun testOut(
                    session: AuthenticatedSession,
                    key: TestOutKey,
                ) = sitting()

                override suspend fun answer(
                    session: AuthenticatedSession,
                    key: TestOutKey,
                    input: TestOutAnswerInput,
                ) = sitting()

                override suspend fun finish(
                    session: AuthenticatedSession,
                    key: TestOutKey,
                ) = sitting(
                    TestOutResult(
                        answered = if (stopped) 1 else 3,
                        changeId = UUID.randomUUID().takeIf { passed },
                        correct = if (passed) 3 else 1,
                        lessonsSkipped = if (passed) 4 else 0,
                        passed = passed,
                        total = 3,
                        undone = false,
                        week = null,
                    ),
                )
            }
        val source =
            object : GenerationSource {
                override fun events(id: String) = emptyFlow<GenerationEvent>()

                override suspend fun status(id: String) = Generation.Status.RUNNING
            }
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession(ANA, "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val store = TestOutStore(api, cache) { "UTC" }
        return TestOutViewModel(
            UUID.randomUUID(),
            null,
            sittingId,
            store,
            PlanStore(FakePlanApi(), cache),
            source,
            SavedStateHandle(),
        ).also {
            it.begin(sitting(answered = saved))
        }
    }

    private fun write(name: String) {
        rule.waitForIdle()
        val bitmap = rule.onRoot().captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png"), bitmap)
    }

    private fun intro(
        name: String,
        writing: Boolean = false,
        fold: Boolean = false,
        topic: String = CHAPTER,
    ) {
        val viewModel = viewModel()
        rule.setContent {
            ZoonkTheme {
                val ui by viewModel.ui.collectAsStateWithLifecycle()
                TestOutPreparing(viewModel, ui.copy(writing = writing), "Test: $topic", topic, rememberAppNavigator())
            }
        }
        if (fold) rule.unfoldBook(folds)
        write(name)
    }

    private fun run(
        name: String,
        topic: String = CHAPTER,
        answered: Int = 0,
        saved: Int = 0,
    ) {
        val viewModel = viewModel(saved = saved)
        repeat(answered) { viewModel.answer(questions, questions[it], Answer.Choice(0)) }
        rule.setContent {
            ZoonkTheme {
                val ui by viewModel.ui.collectAsStateWithLifecycle()
                val page = TestOutRunPage("Test: $topic", topic, "sitting", questions, TrueFalseWords.TrueFalse, lessonsAhead = 4)
                TestOutQuestions(page, viewModel, ui, AppContainer.preview(rule.activity)) {}
            }
        }
        write(name)
    }

    private fun result(
        name: String,
        passed: Boolean = true,
        fold: Boolean = false,
        undone: Boolean = false,
        dark: Boolean = false,
        stopped: Boolean = false,
    ) {
        val viewModel = viewModel(passed, stopped)
        if (stopped) {
            viewModel.answer(questions, questions.first(), Answer.Choice(0))
            viewModel.stop()
        } else {
            questions.forEach { viewModel.answer(questions, it, Answer.Choice(0)) }
        }
        rule.setContent {
            ZoonkTheme(darkTheme = dark) {
                val ui by viewModel.ui.collectAsStateWithLifecycle()
                val shown = if (undone) ui.copy(undo = UndoState.Done) else ui
                shown.outcome?.let { TestOutResult(it, shown, viewModel, onClose = {}) }
            }
        }
        rule.mainClock.advanceTimeBy(10_000)
        if (fold) rule.unfoldBook(folds)
        write(name)
    }

    private fun waysOut(name: String) {
        rule.setContent {
            ZoonkTheme { TestWaysOut(TestStop(onStop = {}), remember { mutableStateOf(true) }, leave = {}) }
        }
        rule.waitForIdle()
        writeRender(File(folder, "$name.png"), rule.onNode(isDialog()).captureRender().asAndroidBitmap())
    }

    private fun nothingToSkip(
        name: String,
        dark: Boolean = false,
        fold: Boolean = false,
    ) {
        rule.setContent { ZoonkTheme(darkTheme = dark) { TestOutNothingToSkip(onClose = {}) } }
        if (fold) rule.unfoldBook(folds)
        write(name)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneNothingToSkip() = nothingToSkip("phone-nothing-to-skip")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun tabletNothingToSkipDark() = nothingToSkip("tablet-nothing-to-skip-dark", dark = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun openBookNothingToSkip() = nothingToSkip("open-book-nothing-to-skip", fold = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLevelIntro() = intro("phone-level-intro", topic = LEVEL)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLevelRun() = run("phone-level-run", topic = LEVEL)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneRunSecondQuestion() = run("phone-run-second", answered = 1)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneReopenedWithEveryAnswerSaved() = run("phone-reopened-unfinished", saved = questions.size)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletLevelRun() = run("tablet-level-run", topic = LEVEL)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneIntro() = intro("phone-intro")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneRun() = run("phone-run")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneRunLargeFont() {
        RuntimeEnvironment.setFontScale(2f)
        run("phone-run-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletRun() = run("tablet-run")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneRunDark() = run("phone-run-dark")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneWritingDark() = intro("phone-writing-dark", writing = true)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun tabletRunDark() = run("tablet-run-dark")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletIntro() = intro("tablet-intro")

    @Test
    @Config(qualifiers = "de-w360dp-h780dp-xxhdpi")
    fun narrowGermanLongTitleIntro() = intro("narrow-de-long-intro", topic = LONG_GERMAN_CHAPTER)

    @Test
    @Config(qualifiers = "de-w360dp-h780dp-xxhdpi")
    fun narrowGermanLongTitleRun() = run("narrow-de-long-run", topic = LONG_GERMAN_CHAPTER)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phonePassed() = result("phone-passed")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneUndone() = result("testout-phone-undone-light", undone = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneUndoneDark() = result("testout-phone-undone-dark", undone = true, dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneNotPassed() = result("phone-not-passed", passed = false)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneStoppedEarly() = result("phone-stopped-early", passed = false, stopped = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWaysOut() = waysOut("phone-ways-out")

    @Test
    @Config(qualifiers = "de-w411dp-h891dp-xxhdpi")
    fun phoneWaysOutGerman() = waysOut("phone-ways-out-de")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletPassed() = result("tablet-passed")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookIntro() = intro("testout-book-intro", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookIntro() = intro("testout-small-book-intro", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookWriting() = intro("testout-book-writing", writing = true, fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookWriting() = intro("testout-small-book-writing", writing = true, fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookPassed() = result("testout-book-passed", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookPassed() = result("testout-small-book-passed", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookPassedAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        result("testout-book-passed-font200", fold = true)
    }

    private companion object {
        const val CHAPTER = "Porcentagem"
        const val LEVEL = "Spanish B2"
        const val LONG_GERMAN_CHAPTER = "Prozentrechnung im Alltag: Rabatte, Zinseszinsen und Mehrwertsteuer verstehen"
    }
}
