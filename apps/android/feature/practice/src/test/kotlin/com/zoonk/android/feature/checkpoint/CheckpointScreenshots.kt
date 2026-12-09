package com.zoonk.android.feature.checkpoint

import android.graphics.Bitmap
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.isPopup
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.feature.player.SessionSteps
import com.zoonk.android.feature.practice.FailingSessionContinuation
import com.zoonk.android.feature.practice.studyFeedback
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.feature.session.fixture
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
import com.zoonk.api.models.Checkpoint
import com.zoonk.api.models.StudyAnswerFeedback
import com.zoonk.api.models.StudyAnswerInput
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudySession
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/**
 * Review screenshots of the checkpoint duel, written only on demand:
 * `./gradlew :feature:practice:testDebugUnitTest --tests '*CheckpointScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CheckpointScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private fun show(
        name: String,
        checkpoint: Checkpoint = checkpoint(),
        feedback: (StudyAnswerInput) -> StudyAnswerFeedback = { studyFeedback(isCorrect = true) },
        offersStop: Boolean = false,
        play: () -> Unit = {},
    ) {
        val api =
            object : CheckpointApi {
                override suspend fun checkpoint(
                    session: AuthenticatedSession,
                    blockId: UUID,
                ) = checkpoint

                override suspend fun answer(
                    session: AuthenticatedSession,
                    checkpoint: Checkpoint,
                    input: StudyAnswerInput,
                ) = feedback(input)

                override suspend fun finish(
                    session: AuthenticatedSession,
                    checkpoint: Checkpoint,
                    timeZone: String,
                ): StudyBlockCompletion = error("Not used")
            }
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession(ANA, "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val viewModel = CheckpointViewModel(checkpoint.blockId, CheckpointStore(api, cache) { "UTC" })
        runBlocking { viewModel.checkpoint.load() }
        viewModel.begin((viewModel.checkpoint.state.value as LoadState.Loaded).value)

        val app =
            AppContainer.preview(rule.activity, account = if (offersStop) account(ANA) else null)
        if (offersStop) {
            app.scope.launch { app.sessions.restore() }
            rule.waitUntil {
                shadowOf(Looper.getMainLooper()).idle()
                app.sessions.state.value is SessionState.SignedIn
            }
            val block = fixture("study-block", "id" to checkpoint.blockId.toString(), "kind" to "checkpoint", "screen" to "challenge")
            app.studySessions.day[requireNotNull(checkpoint.sessionId)].replace(
                decodeFixture<StudySession>("study-session", "blocks" to JsonArray(listOf(block))),
            )
        }
        rule.setContent {
            ZoonkTheme {
                val duel by viewModel.duel.collectAsStateWithLifecycle()
                val navigator = rememberAppNavigator()
                duel?.let {
                    if (it.state.showsResult) {
                        DuelResult(it, viewModel, app, navigator)
                    } else if (offersStop) {
                        DuelPlayWithMenu(it, viewModel, app, navigator)
                    } else {
                        DuelPlay(it, viewModel, app)
                    }
                }
            }
        }
        play()
        rule.waitForIdle()
        val bitmap = (if (offersStop) rule.onNode(isPopup()) else rule.onRoot()).captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png"), bitmap)
    }

    private fun confirm(choice: String = "Mars") {
        rule.onNodeWithText(choice, substring = true).tapForRender()
        rule.onNodeWithText(appString(R.string.practice_check)).tapForRender()
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xxhdpi")
    fun bookRight() =
        show("book-right") {
            rule.unfoldBook(folds)
            confirm()
        }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneDuel() = show("phone-duel")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWrong() = show("phone-wrong", feedback = { studyFeedback(isCorrect = false) }) { confirm("Moon") }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneStopAfterVerdict() =
        show("duel-stop-after-verdict", offersStop = true, feedback = { studyFeedback(isCorrect = false) }) {
            confirm("Moon")
            writeRender(File(folder, "duel-verdict-with-menu.png"), rule.onRoot().captureRender().asAndroidBitmap())
            rule.onNodeWithContentDescription(appString(R.string.feedback_more)).tapForRender()
            rule.onNodeWithText(appString(R.string.session_next_stop)).assertIsDisplayed()
        }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLost() =
        show("phone-lost", checkpoint(duelQuestion(Q1, answered = false), duelQuestion(Q2), duelQuestion(Q3)), feedback = {
            studyFeedback(isCorrect = false)
        }, play = { confirm("Moon") })

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletRight() = show("tablet-right", play = { confirm() })

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWeekly() = show("phone-checkpoint-weekly", checkpoint(kind = "weekly"))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneResultLostEarlier() =
        show(
            "phone-result-lost",
            checkpoint(
                fields =
                    arrayOf(
                        "status" to "completed",
                        "retry" to "tomorrow",
                        "reinforcementLessons" to 2,
                        "result" to
                            kotlinx.serialization.json.JsonObject(
                                mapOf(
                                    "correct" to kotlinx.serialization.json.JsonPrimitive(1),
                                    "passed" to kotlinx.serialization.json.JsonPrimitive(false),
                                    "total" to kotlinx.serialization.json.JsonPrimitive(3),
                                ),
                            ),
                    ),
            ),
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneResultWon() = showWon("phone-result-won")

    @Test
    @Config(qualifiers = BOOK)
    fun bookResultWon() = showWon("book-result-won", play = { rule.unfoldBook(folds) })

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletResultWon() = showWon("tablet-result-won")

    @Test
    @Config(qualifiers = "w1280dp-h1300dp-land-night-xhdpi")
    fun wideResultLostDark() =
        showResult(
            "duel-answers-lost-wide-dark",
            checkpoint(fields = arrayOf("answeredQuestions" to lossAnswers)),
            dark = true,
            answers = lossAnswers,
        )

    @Test
    @Config(qualifiers = "w360dp-h1200dp-xxhdpi")
    fun tenAnswersAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        showResult(
            "duel-answers-ten-font200",
            ended =
                JsonObject(lostBoss + mapOf("correct" to JsonPrimitive(7), "passed" to JsonPrimitive(true), "total" to JsonPrimitive(10))),
            answers = JsonArray(emptyList()),
            story =
                story(
                    """{"id":"duel","kind":"duelOutcome","answered":10,"badgeId":"$Q1","brainPower":230,"correct":7,
                       "outcome":"won","passMark":7,"seconds":185}""",
                ),
            verify = { rule.onNodeWithText(appPlural(R.plurals.checkpoint_right_of, 7, 7, 10)).assertIsDisplayed() },
        )
    }

    private fun showWon(
        name: String,
        play: () -> Unit = {},
    ) = show(
        name,
        checkpoint(
            fields =
                arrayOf(
                    "status" to "completed",
                    "result" to
                        JsonObject(mapOf("correct" to JsonPrimitive(2), "passed" to JsonPrimitive(true), "total" to JsonPrimitive(3))),
                    "answeredQuestions" to
                        JsonArray(listOf(verdict(Q1, true), verdict(Q2, false), verdict(Q3, true))),
                    "nextPhase" to JsonObject(mapOf("index" to JsonPrimitive(1), "name" to JsonPrimitive("Energy"))),
                    "reward" to
                        JsonObject(
                            mapOf(
                                "badge" to JsonPrimitive(true),
                                "brainPower" to JsonPrimitive(506),
                                "glasses" to kotlinx.serialization.json.JsonNull,
                                "phaseComplete" to JsonPrimitive(true),
                            ),
                        ),
                ),
        ),
        play = play,
    )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneAnswerNotSaved() =
        show("phone-not-saved", feedback = {
            throw com.zoonk.android.data
                .ApiException(com.zoonk.android.data.ApiError.Network)
        }, play = { confirm() })

    private val defaultAnswers =
        JsonArray(
            listOf(Q1, Q2).mapIndexed { index, id ->
                JsonObject(
                    mapOf(
                        "correctAnswer" to JsonObject(mapOf("selectedIndex" to JsonPrimitive(0))),
                        "explanation" to JsonPrimitive("Mars orbits the Sun; the Moon orbits Earth."),
                        "isCorrect" to JsonPrimitive(index == 0),
                        "itemId" to JsonPrimitive(id),
                        "workedSteps" to JsonArray(emptyList()),
                    ),
                )
            },
        )

    private val lossAnswers =
        JsonArray(
            listOf(
                defaultAnswers[1],
                defaultAnswers[0],
                JsonObject(defaultAnswers[1].jsonObject + ("itemId" to JsonPrimitive(Q3))),
            ),
        )

    private fun verdict(
        id: String,
        right: Boolean,
    ) = JsonObject(mapOf("itemId" to JsonPrimitive(id), "isCorrect" to JsonPrimitive(right)))

    private fun mathQuestion(
        id: String,
        format: String,
        question: String,
        options: List<String>? = null,
    ) = fixture(
        "checkpoint-question",
        "itemId" to id,
        "format" to format,
        "question" to question,
        "options" to options?.let { JsonArray(it.map(::JsonPrimitive)) },
    )

    private fun reviewAnswer(
        id: String,
        correct: Pair<String, JsonPrimitive>,
        isCorrect: Boolean,
        explanation: String,
    ) = JsonObject(
        mapOf(
            "correctAnswer" to JsonObject(mapOf(correct)),
            "explanation" to JsonPrimitive(explanation),
            "isCorrect" to JsonPrimitive(isCorrect),
            "itemId" to JsonPrimitive(id),
            "workedSteps" to JsonArray(emptyList()),
        ),
    )

    /** Math, a long formula, a number, a typed name and a true/false answer, as #2770 draws them. */
    private val mathRead =
        checkpoint(
            mathQuestion(
                M1,
                "multipleChoice",
                "Quais são as raízes de \$x^2 - 5x + 6 = 0\$?",
                listOf("\$x = 2\$ e \$x = 3\$", "\$x = 1\$ e \$x = 6\$"),
            ),
            mathQuestion(
                M2,
                "multipleChoice",
                "Qual expressão dá as raízes de \$ax^2 + bx + c = 0\$?",
                listOf(
                    "\$x = \\\\frac{-b \\\\pm \\\\sqrt{b^2 - 4ac}}{2a} \\\\text{, com } a \\\\neq 0 \\\\text{ e } \\\\Delta = b^2 - 4ac \\\\geq 0\$",
                    "\$x = \\\\frac{b \\\\pm \\\\sqrt{b^2 + 4ac}}{2a}\$",
                ),
            ),
            mathQuestion(M3, "numeric", "Quanto é \$\\\\frac{3}{4}\$ de \$80\$?"),
            mathQuestion(M4, "typed", "Que método inicia um objeto em Python?"),
            mathQuestion(M5, "trueFalse", "\$25\\\\%\$ de \$80\$ é \$25\$."),
        )

    private val mathAnswers =
        JsonArray(
            listOf(
                reviewAnswer(M1, "selectedIndex" to JsonPrimitive(0), true, "Fatorando, \$(x - 2)(x - 3) = 0\$."),
                reviewAnswer(M2, "selectedIndex" to JsonPrimitive(0), false, "É a fórmula de Bhaskara."),
                reviewAnswer(M3, "number" to JsonPrimitive(60), false, "\$\\\\frac{3}{4} \\\\times 80 = 60\$."),
                reviewAnswer(M4, "text" to JsonPrimitive("__init__"), false, "O nome tem dois sublinhados de cada lado."),
                reviewAnswer(M5, "isTrue" to JsonPrimitive(false), true, "\$25\\\\%\$ de \$80\$ é \$20\$."),
            ),
        )

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xxhdpi")
    fun phoneResultMath() = showResult("checkpoint-math-phone", mathRead, answers = mathAnswers, openReview = true)

    @Test
    @Config(qualifiers = "w411dp-h2400dp-night-xxhdpi")
    fun phoneResultMathDark() = showResult("checkpoint-math-phone-dark", mathRead, dark = true, answers = mathAnswers, openReview = true)

    @Test
    @Config(qualifiers = "w360dp-h2400dp-xxhdpi")
    fun narrowResultMath() = showResult("checkpoint-math-narrow", mathRead, answers = mathAnswers, openReview = true)

    @Test
    @Config(qualifiers = "w1280dp-h1600dp-night-xhdpi")
    fun tabletResultMathDark() = showResult("checkpoint-math-tablet-dark", mathRead, dark = true, answers = mathAnswers, openReview = true)

    private fun showResult(
        name: String,
        read: Checkpoint = checkpoint(),
        ended: JsonObject = JsonObject(lostBoss),
        fold: Boolean = false,
        dark: Boolean = false,
        rightToLeft: Boolean = false,
        answers: JsonArray = defaultAnswers,
        openReview: Boolean = false,
        story: JsonObject? = null,
        steps: SessionSteps? = null,
        verify: () -> Unit = {},
    ) {
        val missionKind = if (ended["kind"] == JsonPrimitive("weekly")) "weeklyChallenge" else "challenge"
        val missionDone = missionKind == "weeklyChallenge" || ended["passed"] == JsonPrimitive(true)
        val completion: StudyBlockCompletion =
            com.zoonk.android.feature.session.decodeFixture(
                "study-block-completion",
                "checkpoint" to JsonObject(ended + ("answers" to answers)),
                "story" to story,
                "missions" to missions(missionKind, missionDone),
                "completedMissions" to JsonArray(if (missionDone) listOf(JsonPrimitive(missionKind)) else emptyList()),
                // Core pays the day's bonus only once every mission is done, and the review mission never is here.
                "fullMeal" to JsonObject(mapOf("bonus" to JsonPrimitive(20), "paid" to JsonPrimitive(false))),
                "reached" to
                    JsonObject(
                        mapOf(
                            "energy" to JsonPrimitive(64),
                            "level" to
                                JsonObject(
                                    mapOf(
                                        "brainPower" to JsonPrimitive(3501),
                                        "color" to JsonPrimitive("yellow"),
                                        "level" to JsonPrimitive(3),
                                    ),
                                ),
                        ),
                    ),
            )
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession(ANA, "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val api =
            object : CheckpointApi {
                override suspend fun checkpoint(
                    session: AuthenticatedSession,
                    blockId: UUID,
                ) = read

                override suspend fun answer(
                    session: AuthenticatedSession,
                    checkpoint: Checkpoint,
                    input: StudyAnswerInput,
                ): StudyAnswerFeedback = error("Not used")

                override suspend fun finish(
                    session: AuthenticatedSession,
                    checkpoint: Checkpoint,
                    timeZone: String,
                ): StudyBlockCompletion = error("Not used")
            }
        val viewModel =
            CheckpointViewModel(read.blockId, CheckpointStore(api, cache) { "UTC" }, sessionId = steps?.let { UUID(0, 1) }, steps = steps)
        val duel = Duel(read.read(), DuelState.of(read).finished(completion))
        rule.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = dark) {
                CompositionLocalProvider(LocalLayoutDirection provides if (rightToLeft) LayoutDirection.Rtl else LayoutDirection.Ltr) {
                    DuelResult(duel, viewModel, AppContainer.preview(rule.activity), rememberAppNavigator())
                }
            }
        }
        if (fold) rule.unfoldBook(folds)
        rule.mainClock.advanceTimeBy(10_000)
        rule.waitForIdle()
        verify()
        if (openReview) {
            rule.onNodeWithText(rule.activity.getString(R.string.checkpoint_answers_button)).tapForRender()
            rule.mainClock.advanceTimeBy(1_000)
            rule.waitForIdle()
        }
        val bitmap = (if (openReview) rule.onNode(isDialog()) else rule.onRoot()).captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png"), bitmap)
    }

    @Test
    @Config(qualifiers = "en-w390dp-h850dp-xxhdpi")
    fun answersLabelEnglish() = showAnswersLabel("duel-answers-button-en", "See answers")

    @Test
    @Config(qualifiers = "en-w390dp-h850dp-xxhdpi", fontScale = 2f)
    fun answersLabelEnglishAtLargeText() = showAnswersLabel("duel-answers-button-en-font200", "See answers", sharesRow = false)

    @Test
    @Config(qualifiers = "pt-rBR-w390dp-h850dp-xxhdpi")
    fun answersLabelPortuguese() = showAnswersLabel("duel-answers-button-pt", "Ver respostas")

    @Test
    @Config(qualifiers = "pt-rBR-w390dp-h850dp-xxhdpi", fontScale = 2f)
    fun answersLabelPortugueseAtLargeText() = showAnswersLabel("duel-answers-button-pt-font200", "Ver respostas", sharesRow = false)

    /** The bar keeps Back, [label] and Continue on one row while their labels fit, else Continue takes a row of its own, last. */
    private fun showAnswersLabel(
        name: String,
        label: String,
        sharesRow: Boolean = true,
    ) = showResult(
        name,
        trickster(paidNow = true),
        ended = JsonObject(weeklyDone + ("passMark" to JsonPrimitive(3))),
        story =
            story(
                """{"id":"duel","kind":"duelOutcome","answered":3,"badgeId":"$Q1",
                "brainPower":230,"correct":3,"outcome":"won","passMark":3,"seconds":185}""",
            ),
        verify = {
            val backLabel = rule.activity.getString(R.string.navigation_back)
            val continueLabel = rule.activity.getString(R.string.steps_continue)
            val back = rule.onNodeWithContentDescription(backLabel).assertIsDisplayed().getUnclippedBoundsInRoot()
            val answers = rule.onNodeWithText(label).assertIsDisplayed().getUnclippedBoundsInRoot()
            val next = rule.onNodeWithText(continueLabel).assertIsDisplayed().getUnclippedBoundsInRoot()
            if (sharesRow) {
                val centers = listOf(back, answers, next).map { (it.top.value + it.bottom.value) / 2 }
                assertTrue("Back, $label and $continueLabel should share a row: $centers", centers.max() - centers.min() <= 1f)
                assertTrue("$label should sit between Back and Continue", back.right <= answers.left && answers.right <= next.left)
            } else {
                val centers = listOf(back, answers).map { (it.top.value + it.bottom.value) / 2 }
                assertTrue("Back and $label should share a row: $centers", centers.max() - centers.min() <= 1f)
                assertTrue("$continueLabel should take its own row under $label: $answers, $next", answers.bottom <= next.top)
            }
        },
    )

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun alreadyPaidDuelFreshUsesCoreRecap() =
        showResult(
            "already-paid-duel-fresh",
            trickster(paidNow = false),
            ended = JsonObject(weeklyDone + ("passMark" to JsonPrimitive(3))),
            story =
                story(
                    """{"id":"done","kind":"done","brainPower":30,"correct":3,"total":3,"netScore":null,"seconds":185,"taskKind":"checkpoint"}""",
                ),
            verify = ::assertRecap,
        )

    @Test
    @Config(qualifiers = "w800dp-h920dp-night-xhdpi", fontScale = 2f)
    fun alreadyPaidDuelReopenedUsesSavedRecap() =
        show("already-paid-duel-reopened", trickster(paidNow = false, completed = true), play = ::assertRecap)

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun firstPaidDuelKeepsItsShowdownAndGlasses() {
        showResult(
            "first-paid-duel",
            trickster(paidNow = true),
            ended = JsonObject(weeklyDone + ("passMark" to JsonPrimitive(3))),
            story =
                story(
                    """{"id":"duel","kind":"duelOutcome","answered":3,"badgeId":"$Q1","brainPower":230,"correct":3,"outcome":"won","passMark":3,"seconds":185,"wins":5},
                    {"id":"glasses","kind":"milestone","key":"aviator","milestoneId":"$Q2","milestoneKind":"glasses","shownAt":null}""",
                ),
            verify = {
                rule.onNodeWithText(appString(R.string.checkpoint_beat)).assertIsDisplayed()
                rule.onNodeWithText("+230").assertIsDisplayed()
                rule.onNodeWithText(appString(R.string.collection_challenge_wins)).assertIsDisplayed()
            },
        )
        rule.onNodeWithText(appString(R.string.practice_continue)).tapForRender()
        rule.onNodeWithText(appString(R.string.ceremony_glasses_aviator)).assertIsDisplayed()
        writeRender(File(folder, "first-paid-duel-glasses.png"), rule.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun firstPaidDuelReopenedKeepsItsShowdown() =
        show(
            "first-paid-duel-reopened",
            trickster(paidNow = true, completed = true),
            play = {
                rule.onNodeWithText(appString(R.string.checkpoint_beat)).assertIsDisplayed()
                rule.onNodeWithText("+230").assertIsDisplayed()
                rule.onNodeWithText(appString(R.string.collection_challenge_wins)).assertIsDisplayed()
            },
        )

    private fun assertRecap() {
        rule.onNodeWithText(appString(R.string.player_challenge_complete)).assertIsDisplayed()
        rule.onNodeWithText("+30").assertIsDisplayed()
        rule.onNodeWithText(appPlural(R.plurals.checkpoint_right_of, 3, 3, 3)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.checkpoint_beat)).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.collection_challenge_wins)).assertDoesNotExist()
    }

    private fun trickster(
        paidNow: Boolean,
        completed: Boolean = false,
    ) = checkpoint(
        kind = "weekly",
        passMark = 3,
        fields =
            arrayOf(
                "weeklyActivity" to "trickster",
                "status" to if (completed) "completed" else "active",
                "result" to if (completed) JsonObject(weeklyDone - "kind" - "passMark") else null,
                "reward" to
                    ApiJson.parseToJsonElement(
                        """{"badge":$paidNow,"brainPower":${if (paidNow) 230 else 30},"glasses":null,"phaseComplete":false}""",
                    ),
            ),
    )

    private fun story(beats: String): JsonObject =
        ApiJson.parseToJsonElement("""{"completionId":"$Q3","version":1,"beats":[$beats]}""").jsonObject

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletResultLost() = showResult("tablet-result-lost")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneResultLostFresh() =
        showResult(
            "phone-result-lost-fresh",
            checkpoint(fields = arrayOf("answeredQuestions" to lossAnswers)),
            answers = lossAnswers,
            story =
                story(
                    """{"id":"duel","kind":"duelOutcome","answered":3,"badgeId":null,"brainPower":24,"correct":1,
                   "outcome":"lost","passMark":2,"seconds":185}""",
                ),
            verify = { rule.onNodeWithText("+24").assertIsDisplayed() },
        )

    private val lostBoss =
        mapOf(
            "correct" to JsonPrimitive(1),
            "kind" to JsonPrimitive("boss"),
            "passMark" to JsonPrimitive(2),
            "passed" to JsonPrimitive(false),
            "total" to JsonPrimitive(3),
        )

    private val weeklyDone =
        mapOf(
            "correct" to JsonPrimitive(3),
            "kind" to JsonPrimitive("weekly"),
            "passMark" to JsonPrimitive(0),
            "passed" to JsonPrimitive(true),
            "total" to JsonPrimitive(3),
        )

    private val weeklyReward =
        "reward" to
            JsonObject(
                mapOf(
                    "badge" to JsonPrimitive(false),
                    "brainPower" to JsonPrimitive(300),
                    "glasses" to kotlinx.serialization.json.JsonNull,
                    "phaseComplete" to JsonPrimitive(false),
                ),
            )

    private val weekly = checkpoint(kind = "weekly", fields = arrayOf(weeklyReward))

    private fun missions(
        kind: String,
        done: Boolean,
    ) = JsonArray(
        listOf(kind to if (done) "done" else "todo", "review" to "todo").map { (kind, status) ->
            JsonObject(
                mapOf(
                    "done" to JsonPrimitive(if (status == "done") 1 else 0),
                    "kind" to JsonPrimitive(kind),
                    "status" to JsonPrimitive(status),
                    "total" to JsonPrimitive(1),
                ),
            )
        },
    )

    @Test
    @Config(qualifiers = BOOK)
    fun bookResultLostFresh() = showResult("book-result-lost-fresh", fold = true)

    @Test
    @Config(qualifiers = SMALL_BOOK)
    fun smallBookResultLostFresh() = showResult("small-book-result-lost-fresh", fold = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookResultWeeklyFresh() = showResult("book-result-weekly-fresh", weekly, JsonObject(weeklyDone), fold = true)

    @Test
    @Config(qualifiers = SMALL_BOOK)
    fun smallBookResultWeeklyFresh() = showResult("small-book-result-weekly-fresh", weekly, JsonObject(weeklyDone), fold = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookResultWeeklyFreshRightToLeft() =
        showResult("book-result-weekly-fresh-rtl", weekly, JsonObject(weeklyDone), fold = true, rightToLeft = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookResultWeeklyFreshDark() =
        showResult("book-result-weekly-fresh-dark-more-contrast", weekly, JsonObject(weeklyDone), fold = true, dark = true)

    @Test
    @Config(qualifiers = BOOK, fontScale = 2f)
    fun bookResultWeeklyFreshLargeFont() = showResult("book-result-weekly-fresh-font200", weekly, JsonObject(weeklyDone), fold = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneResultWeeklyFresh() = showResult("phone-result-weekly-fresh", weekly, JsonObject(weeklyDone))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneResultWeeklyContinueFailed() =
        showResult(
            "phone-result-weekly-continue-failed",
            weekly,
            JsonObject(weeklyDone),
            story = story("""{"id":"done","kind":"done","brainPower":30,"correct":3,"total":3,"seconds":185,"taskKind":"checkpoint"}"""),
            steps = FailingSessionContinuation(),
            verify = {
                rule.onNodeWithText(appString(R.string.practice_continue)).tapForRender()
                rule.onNodeWithText(appString(R.string.player_next_step_failed)).assertIsDisplayed()
            },
        )

    @Test
    @Config(qualifiers = MEDIUM)
    fun mediumResultWeeklyFresh() = showResult("medium-result-weekly-fresh", weekly, JsonObject(weeklyDone))

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletResultWeeklyFresh() = showResult("tablet-result-weekly-fresh", weekly, JsonObject(weeklyDone))

    @Test
    @Config(qualifiers = BOOK)
    fun bookResultWeeklyAgain() =
        show(
            "book-result-weekly-again",
            checkpoint(
                kind = "weekly",
                fields = arrayOf(weeklyReward, "status" to "completed", "result" to JsonObject(weeklyDone - "kind" - "passMark")),
            ),
            play = { rule.unfoldBook(folds) },
        )

    @Test
    @Config(qualifiers = BOOK)
    fun bookResultRemoved() =
        show(
            "book-result-removed",
            checkpoint(fields = arrayOf("status" to "skipped", "endedWithoutQuestions" to true)),
            play = { rule.unfoldBook(folds) },
        )

    @Test
    @Config(qualifiers = BOOK)
    fun bookQuestionsRemoved() = show("book-questions-removed", checkpoint(*emptyArray<JsonObject>()), play = { rule.unfoldBook(folds) })
}

private const val BOOK = "w852dp-h883dp-xhdpi"
private const val SMALL_BOOK = "w707dp-h823dp-xhdpi"
private const val MEDIUM = "w700dp-h840dp-xhdpi"

private const val M1 = "00000000-0000-4000-8000-0000000000a1"
private const val M2 = "00000000-0000-4000-8000-0000000000a2"
private const val M3 = "00000000-0000-4000-8000-0000000000a3"
private const val M4 = "00000000-0000-4000-8000-0000000000a4"
private const val M5 = "00000000-0000-4000-8000-0000000000a5"
