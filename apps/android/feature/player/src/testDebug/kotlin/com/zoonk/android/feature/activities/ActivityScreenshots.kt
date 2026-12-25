package com.zoonk.android.feature.activities

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onRoot
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.activities.code.LocalCodeRuns
import com.zoonk.android.feature.activities.code.LocalCodeSandbox
import com.zoonk.android.feature.activities.code.RegexTest
import com.zoonk.android.feature.activities.code.ScriptedCodeRuns
import com.zoonk.android.feature.activities.code.ScriptedSandbox
import com.zoonk.android.feature.activities.code.patternAnswer
import com.zoonk.android.feature.activities.code.sandboxJson
import com.zoonk.android.feature.guide.GuideWork
import com.zoonk.android.feature.guide.PracticeGuides
import com.zoonk.android.feature.maps.FixtureBaseMaps
import com.zoonk.android.feature.maps.LocalBaseMaps
import com.zoonk.android.feature.player.FakeLessonPlayerApi
import com.zoonk.android.feature.player.LESSON_ID
import com.zoonk.android.feature.player.LessonEnding
import com.zoonk.android.feature.player.LessonPlayer
import com.zoonk.android.feature.player.LessonPlayerExits
import com.zoonk.android.feature.player.LessonPlayerStore
import com.zoonk.android.feature.player.LessonPlayerViewModel
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.engine.HyperdriveStart
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.engine.guided
import com.zoonk.android.feature.player.engine.nextTurn
import com.zoonk.android.feature.player.engine.reduce
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.toStepResult
import com.zoonk.android.feature.player.playable
import com.zoonk.android.feature.player.steps.activityRenderers
import com.zoonk.android.feature.player.testTutor
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GuideLook
import com.zoonk.api.models.GuideMove
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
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
import java.util.Locale
import kotlin.time.Instant

/** A checked screen shows [answer] graded [isCorrect] against the fixture's expected end state, with core's right answer and reason when [graded]. */
private class Shot(
    val fixture: String,
    val answer: ActivityAnswer?,
    val isCorrect: Boolean,
    val name: String = fixture,
    val entered: Boolean = false,
    val graded: Pair<String?, String?>? = null,
)

private const val UNSAFE_PATTERN = "(a+)+"

private fun sent(answer: String) = ApiJson.decodeFromString(ActivityAnswer.serializer(), answer)

/** Every fixture of a template with a renderer, checked right and missed, and wrong guesses to show their misses. */
private val shots =
    listOf(
        Shot("guessReveal", numericAnswer(40.0), false, "guess-forty"),
        Shot("guessReveal", numericAnswer(1.0), false, "guess-one"),
        Shot("guessReveal", numericAnswer(10.0), false, "guess-off"),
        Shot("guessReveal.money", numericAnswer(900.0), false, "guess-money"),
        Shot("patternTester.algebra", patternAnswer("5(p + 2)"), true, "patternTester.algebra-written", entered = true),
        Shot("patternTester.algebra", patternAnswer("5(p + 2"), false, "patternTester.algebra-open", entered = true),
        Shot("patternTester.algebra", patternAnswer("5(x + 2)"), false, "patternTester.algebra-unknown", entered = true),
        Shot("patternTester.algebra", patternAnswer("5p +"), false, "patternTester.algebra-unfinished", entered = true),
        Shot("patternTester.algebra", patternAnswer("5(p + 123456789))"), false, "patternTester.algebra-unreadable", entered = true),
        Shot("patternTester.algebra", patternAnswer("p/(p - 3)"), false, "patternTester.algebra-no-value", entered = true),
        Shot("patternTester.spreadsheet", patternAnswer("=a1*(1+b1)"), true, "patternTester.spreadsheet-explicit", entered = true),
        Shot("patternTester.spreadsheet", patternAnswer("=A1(1+B1)"), false, "patternTester.spreadsheet-implied", entered = true),
        Shot("patternTester.spreadsheet", patternAnswer("=A1*(1+B1))"), false, "patternTester.spreadsheet-extra-bracket", entered = true),
        Shot("patternTester", ActivityFixtures.rightAnswer("patternTester"), true, "patternTester.regex-tested", entered = true),
        Shot("patternTester", patternAnswer("""^\d{5}$"""), false, "patternTester.regex-partial", entered = true),
        Shot("patternTester", patternAnswer("""(\d"""), false, "patternTester.regex-unfinished", entered = true),
        Shot("patternTester", patternAnswer(UNSAFE_PATTERN), false, "patternTester.regex-unsafe", entered = true),
        // The board sweep's other misses: the code runner's unedited starter, which shows its authored hint, and source
        // marks that need every entry of the key.
        Shot("codeRunner", sent("""{"kind":"output","output":"4950"}"""), false, "codeRunner.unedited-missed", entered = true),
        Shot(
            "sourceComparison",
            sent("""{"kind":"selection","ids":["p2","p1b"]}"""),
            false,
            "sourceComparison.everyKeyEntry-missed",
            entered = true,
        ),
    ) +
        ActivityFixtures.names
            .filter { it.substringBefore('.') in activityRenderers }
            .sorted()
            .map { Shot(it, ActivityFixtures.rightAnswer(it), isCorrect = true) } +
        // The miss main's board sweep checks, held before the check, so the two pictures show what a check changes.
        ActivityFixtures.names
            .filter { it.substringBefore('.') in activityRenderers }
            .sorted()
            .mapNotNull { name ->
                ActivityFixtures
                    .missed(
                        name,
                    )?.let { Shot(name, it, false, "$name-missed", entered = true, graded = ActivityFixtures.missedCheck(name)) }
            }

/**
 * Review screenshots of each activity template, answering, checked and explored, written only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*ActivityScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ActivityScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule
    val temporary = TemporaryFolder()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-night-xxhdpi")
    fun patternTesterDarkAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-dark-font200", dark = true, filter = "^patternTester")
    }

    @Test
    @Config(qualifiers = "w700dp-h1400dp-xhdpi")
    fun patternTesterMedium() = capture("medium", filter = "^patternTester")

    @Test
    @Config(qualifiers = "w1280dp-h1000dp-land-xhdpi")
    fun tablet() = capture("tablet")

    @Test
    @Config(qualifiers = "w1280dp-h1600dp-land-xhdpi")
    fun categorizeTabletAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("tablet-font200", filter = "^categorize")
    }

    @Test
    @Config(qualifiers = "w320dp-h2400dp-xxhdpi")
    fun narrowPhoneAtOneAndAHalfTimesTheFontSize() {
        RuntimeEnvironment.setFontScale(1.5f)
        capture("narrow-phone-font150")
    }

    @Test
    @Config(qualifiers = "w320dp-h2400dp-xxhdpi")
    fun narrowPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("narrow-phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun practicesPhone() = capture("phone", practices())

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun practicesPhoneDark() = capture("phone-dark", practices(), dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun practicesPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200", practices())
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun practicesTablet() = capture("tablet", practices())

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun practicesBook() = capture("book", practices(), isBook = true)

    /** Every turn of core's practices as it opens and after each press of its plays. */
    private fun practices(): List<Screen> =
        PracticeGuides.all.flatMap { (name, sample) ->
            val step = PracticeGuides.step(name)
            val lesson = playable(listOf(step))
            val plays =
                sample.getValue("plays").jsonArray.associate { play ->
                    play.jsonObject
                        .getValue("turn")
                        .jsonPrimitive.content to
                        play.jsonObject
                            .getValue("presses")
                            .jsonArray
                            .map {
                                it.jsonObject
                                    .getValue("press")
                                    .jsonPrimitive.content
                            }
                }
            val screens = mutableListOf<Screen>()
            var state = started(step)
            val show = { what: String ->
                screens +=
                    Screen("practice-$name-${"%02d".format(Locale.ROOT, screens.size + 1)}-$what", lesson, state)
            }
            while (true) {
                val shown = state.guided
                show("turn")
                if (shown == null) break
                // What Show me leaves, where the learner would have answered.
                shown.showMe()?.takeUnless { shown.progress.isDone }?.let { given ->
                    val before = state
                    state = reduce(state, LessonAction.PracticeEdit(step.id, GuideWork.KEY, given.encode()), 0)
                    show("given")
                    state = before
                }
                val look = (shown.turn.move as? GuideMove.GuideLookValue)?.value?.press?.takeIf { it != GuideLook.Press.CONTINUE }
                (plays[shown.turn.id] ?: listOfNotNull(look?.value)).forEach { press ->
                    val work = state.guided?.press(press) ?: return@forEach
                    state = reduce(state, LessonAction.PracticeEdit(step.id, GuideWork.KEY, work.encode()), 0)
                    show("pressed")
                }
                // Core's plays leave out the turns that move a control, which only Show me can end here.
                state.guided?.showMe()?.takeUnless { state.guided?.progress?.isDone == true }?.let { work ->
                    state = reduce(state, LessonAction.PracticeEdit(step.id, GuideWork.KEY, work.encode()), 0)
                    show("pressed")
                }
                state = state.nextTurn() ?: break
            }
            screens
        }

    private data class Screen(
        val name: String,
        val lesson: PlayableLesson,
        val state: LessonPlayerState,
    )

    private fun started(step: LessonStep) =
        reduce(
            LessonPlayerState.initial(LESSON_ID, listOf(step), now = 0),
            LessonAction.RunStarted("run", emptyList(), HyperdriveStart(emptySet(), 0), Instant.parse("2026-10-29T10:00:00Z")),
            0,
        )

    private fun states(shot: Shot): List<Pair<String, LessonPlayerState>> {
        val initial = started(ActivityFixtures.step(shot.fixture, id = "act"))
        val started = if (initial.bridge) reduce(initial, LessonAction.Continue, 0) else initial
        val answered = shot.answer?.let { reduce(started, LessonAction.SelectAnswer("act", LessonAnswer.Activity(it)), 0) } ?: started
        val checked =
            listOf(
                LessonAction.CheckStarted("act"),
                LessonAction.CheckResolved(
                    "act",
                    checkResult(
                        shot.isCorrect,
                        feedback =
                            shot.graded?.second
                                ?: ActivityFixtures.missedCheck(shot.fixture)?.second?.takeIf { shot.fixture.startsWith("scene") },
                        expected = ActivityFixtures.expected(shot.fixture),
                        correctAnswer = shot.graded?.first,
                    ).copy(readings = ActivityFixtures.readings(shot.fixture)).toStepResult(null),
                    counts = true,
                ),
            ).fold(answered) { state, action -> reduce(state, action, 0) }
        return listOf("${shot.fixture}-answering" to if (shot.entered) answered else started, "${shot.fixture}-checked" to checked)
    }

    private fun activities(): List<Screen> =
        shots.flatMap { shot ->
            states(shot).map { (state, player) ->
                Screen(state.replace(shot.fixture, shot.name), playable(listOf(ActivityFixtures.step(shot.fixture, id = "act"))), player)
            }
        } +
            ActivityFixtures.exploreNames.filter { it.substringBefore('.') in activityRenderers }.sorted().map { name ->
                val step = ActivityFixtures.exploreStep(name, id = "explore")
                Screen("$name-explore", playable(listOf(step)), started(step))
            }

    private fun capture(
        name: String,
        all: List<Screen> = activities(),
        dark: Boolean = false,
        moreContrast: Boolean = false,
        filter: String = "",
        isBook: Boolean = false,
    ) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
        val cache = AppCache(session, scope)
        val drafts = DraftStore(temporary.newFolder(), scope)
        val sandbox =
            ScriptedSandbox(scope)
                .apply {
                    val defaultAnswer = answer
                    answer = { request ->
                        if (request["pattern"]?.jsonPrimitive?.content == UNSAFE_PATTERN) {
                            sandboxJson.encodeToJsonElement<RegexTest>(RegexTest.Unsafe)
                        } else {
                            defaultAnswer(request)
                        }
                    }
                }.sandbox
        val codeRuns = ScriptedCodeRuns()
        val captureFilter = (System.getenv("ZOONK_ACTIVITY_CAPTURE_FILTER") ?: filter).toRegex()
        val screens = all.filter { captureFilter.containsMatchIn(it.name) }
        val viewModel =
            LessonPlayerViewModel(
                LESSON_ID,
                null,
                null,
                LessonPlayerStore(FakeLessonPlayerApi(LessonLoad.Ready(screens.first().lesson)), cache),
                cache,
                session,
                TodayChoices(drafts),
                drafts,
                saved = SavedStateHandle(),
            )
        val exits =
            object : LessonPlayerExits {
                override fun close() = Unit

                override fun open(route: AppRoute) = Unit

                override fun replace(route: AppRoute) = Unit
            }
        var index by mutableIntStateOf(0)

        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                CompositionLocalProvider(
                    LocalSnackbarHostState provides SnackbarHostState(),
                    LocalCodeSandbox provides sandbox,
                    LocalCodeRuns provides codeRuns,
                    LocalBaseMaps provides FixtureBaseMaps,
                ) {
                    key(index) {
                        val (_, lesson, state) = screens[index]
                        LessonPlayer(lesson, state, LessonEnding(), viewModel, exits, rememberAppNavigator(), testTutor)
                    }
                }
            }
        }
        if (isBook) compose.unfoldBook(folds)
        screens.indices.forEach { screen ->
            index = screen
            compose.waitForIdle()
            val scenario = screens[screen].name
            write("$scenario-$name", compose.onRoot().captureRender(scenario = scenario).asAndroidBitmap())
            // A miss's Explain holds the words its board no longer adds under itself.
            val explain = compose.onAllNodesWithText(compose.activity.getString(R.string.verdict_explain))
            if (scenario.endsWith("-missed-checked") && explain.fetchSemanticsNodes().isNotEmpty()) {
                explain.onFirst().tapForRender()
                compose.waitForIdle()
                // The sheet opens in a window of its own, over the board.
                val sheet = compose.onAllNodes(isRoot()).onLast()
                write("$scenario-explain-$name", sheet.captureRender(scenario = "$scenario-explain").asAndroidBitmap())
            }
        }
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }
}
