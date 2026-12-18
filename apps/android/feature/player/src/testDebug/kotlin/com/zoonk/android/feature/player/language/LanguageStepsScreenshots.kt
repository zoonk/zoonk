package com.zoonk.android.feature.player.language

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.audio.previewSpeech
import com.zoonk.android.feature.player.FakeLessonPlayerApi
import com.zoonk.android.feature.player.LESSON_ID
import com.zoonk.android.feature.player.LessonEnding
import com.zoonk.android.feature.player.LessonPlayer
import com.zoonk.android.feature.player.LessonPlayerExits
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.LessonPlayerStore
import com.zoonk.android.feature.player.LessonPlayerViewModel
import com.zoonk.android.feature.player.LocalLessonSpeech
import com.zoonk.android.feature.player.RUN_ID
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.engine.HyperdriveStart
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.reduce
import com.zoonk.android.feature.player.model.ExplanationStepContent
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.SpokenAnswerStepContent
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.SummaryStepContent
import com.zoonk.android.feature.player.model.TitledTip
import com.zoonk.android.feature.player.model.grammarTip
import com.zoonk.android.feature.player.model.toStepResult
import com.zoonk.android.feature.player.playable
import com.zoonk.android.feature.player.testTutor
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.captureScreenRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.PlayableLibraryStepSummaryContentIdeasInner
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
import kotlin.time.Instant

/**
 * Review screenshots of the language screens, written only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*LanguageStepsScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class LanguageStepsScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val temporary = TemporaryFolder()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = capture("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneHeightAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-height-font200", repliesOnly = true)
    }

    @Test
    @Config(qualifiers = "w360dp-h740dp-xxhdpi")
    fun smallPhone() = capture("small-phone", repliesOnly = true)

    @Test
    @Config(qualifiers = "w360dp-h740dp-xxhdpi")
    fun smallPhoneWithLargeText() {
        RuntimeEnvironment.setFontScale(1.3f)
        capture("small-phone-large-text", repliesOnly = true)
    }

    @Test
    @Config(qualifiers = "w915dp-h412dp-land-xxhdpi")
    fun landscapePhone() = capture("landscape-phone", repliesOnly = true)

    @Test
    @Config(qualifiers = "w915dp-h412dp-land-xxhdpi")
    fun landscapeReplyRetry() {
        val player = LessonPlayerHarness(compose) { temporary.newFolder() }
        player.play(reply("italian", 1), withSpeech = true, targetLanguage = "it") {
            grade = { _, _ -> checkResult(checks.size > 1, "Solo andata means a one-way trip.", correctAnswer = "Solo andata, grazie.") }
        }

        fun capture(stage: String) {
            compose.waitForIdle()
            write("reply-retry-$stage-landscape-phone", compose.onRoot().captureRender().asAndroidBitmap())
        }

        compose.onNodeWithText("solo").tapForRender()
        capture("before")
        compose.onNodeWithText(compose.activity.getString(R.string.player_action_send)).tapForRender()
        capture("sent")
        compose.onNodeWithText(compose.activity.getString(R.string.player_action_try_again)).tapForRender()
        capture("again")
        compose.onNodeWithText("andata").tapForRender()
        compose.onNodeWithText("grazie").tapForRender()
        capture("complete")
        compose.onNodeWithText(compose.activity.getString(R.string.player_action_send)).tapForRender()
        capture("right")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("tablet")

    @Test
    @Config(qualifiers = "w1100dp-h720dp-land-xhdpi")
    fun shortTabletWithLargeText() {
        RuntimeEnvironment.setFontScale(1.3f)
        capture("short-tablet", repliesOnly = true)
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("book", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBook() = capture("small-book", fold = true)

    private val tipWithoutSteps =
        LessonStep(
            "s",
            null,
            StepContent.Explanation(
                ExplanationStepContent(
                    text =
                        "Use **quisiera** instead of **quiero** to ask for something politely, as in " +
                            "*Quisiera un café, por favor*. It softens the request, like “I would like” in English.",
                    title = "Querer and quisiera",
                ),
            ),
        )

    private val summary =
        LessonStep(
            "s",
            null,
            StepContent.Summary(
                SummaryStepContent(
                    listOf(
                        "Start a polite request with “Could you”.",
                        "Put the verb right after it, without “to”.",
                        "End with a question mark, even when it sounds like an order.",
                    ).map(::PlayableLibraryStepSummaryContentIdeasInner),
                ),
            ),
        )

    private val screens: List<Pair<String, List<LessonStep>>> =
        listOf(
            "vocabulary" to listOf(vocabulary("s")),
            "alphabet" to listOf(alphabet("s")),
            "translation" to listOf(translation("s")),
            "multiple-choice" to listOf(multipleChoice("s")),
            "reading" to listOf(reading("s")),
            "listening" to listOf(listening("s", audioUrl = "https://blob.test/s.mp3")),
            "fill-blank" to listOf(fillBlank("s")),
            "match-columns" to listOf(matchColumns("s")),
            "tip-english-with-mistake" to listOf(tipStep(grammarTip("english"))),
            "tip-chinese" to listOf(tipStep(grammarTip("chinese"))),
            "tip-chinese-mistake" to listOf(tipStep(grammarTip("chinese-mistake"))),
            "tip-hebrew" to listOf(tipStep(grammarTip("hebrew"))),
            "tip-spanish-same-language" to listOf(tipStep(grammarTip("spanish", sameLanguage = true))),
            "tip-german-two-marks" to listOf(tipStep(grammarTip("german"))),
            "tip-german-reorder" to listOf(tipStep(grammarTip("german-reorder"))),
            "tip-older" to listOf(tipWithoutSteps),
            "summary" to listOf(summary),
        )

    private fun tipStep(written: TitledTip) =
        LessonStep(
            "s",
            null,
            StepContent.Explanation(ExplanationStepContent(text = "", title = written.title, tip = written.tip)),
        )

    private val spokenWithListening =
        LessonStep(
            "s",
            null,
            StepContent.SpokenAnswer(
                SpokenAnswerStepContent(
                    language = "es",
                    prompt = "Say that you see a cat",
                    targetText = "Yo veo un gato.",
                    translation = "I see a cat.",
                ),
                listening = (listening("s", audioUrl = "https://blob.test/s.mp3").content as StepContent.Language).exercise,
            ),
        )

    /** The day's choices each state starts with, by name. */
    private val cantTalkStates = setOf("spoken-heard-instead", "spoken-cant-talk-or-listen")
    private val cantListenStates = setOf("listening-cant-listen", "spoken-cant-talk-or-listen")

    private val otherOrderReading =
        step(
            "s",
            StepKind.Reading,
            "reading",
            sentence =
                """{"audioUrl":null,"distractors":[],"explanation":null,"id":"s-3","ordersPending":false,"otherSentenceOrders":[["Quando","pioveva","è","arrivato","l'autobus"]],
                   "otherTranslationOrders":[],"readsItself":false,"romanization":null,"sentence":"Quando pioveva l'autobus è arrivato",
                   "translation":"Quando chovia o ônibus chegou","translationDistractors":[]}""",
            wordBank = bank("arrivato", "Quando", "l'autobus", "pioveva", "è"),
            sentenceWords = bank("Quando", "pioveva", "l'autobus", "è", "arrivato"),
            promptWords = promptWords("Quando" to null, "chovia" to null, "o" to null, "ônibus" to null, "chegou" to null),
        )

    private fun reply(
        conversation: String,
        turn: Int,
    ) = listOf(ReplyFixtures.steps(conversation)[turn])

    private fun replyChecked(
        conversation: String,
        turn: Int,
        words: List<String>,
        right: Boolean,
        correctAnswer: String? = null,
    ): Array<LessonAction> {
        val id = reply(conversation, turn).single().id
        val sentence = (reply(conversation, turn).single().content as StepContent.Language).exercise.toExercise()?.sentence
        return arrayOf(
            LessonAction.SelectAnswer(id, LessonAnswer.Reply(words)),
            LessonAction.CheckStarted(id),
            LessonAction.CheckResolved(
                id,
                checkResult(right, sentence?.explanation, correctAnswer = correctAnswer).toStepResult(null),
                counts = true,
            ),
        )
    }

    /** A reply nobody listed that the server couldn't judge: the lesson sends no text for it, as main's does. */
    private fun replyUnchecked(
        conversation: String,
        turn: Int,
        words: List<String>,
    ): Array<LessonAction> {
        val step = reply(conversation, turn).single()
        val sentence = (step.content as StepContent.Language).exercise.toExercise()?.sentence
        return arrayOf(
            LessonAction.SelectAnswer(step.id, LessonAnswer.Reply(words)),
            LessonAction.CheckStarted(step.id),
            LessonAction.CheckResolved(
                step.id,
                checkResult(false, checked = false, correctAnswer = sentence?.sentence).toStepResult(""),
                counts = false,
            ),
        )
    }

    /** The conversations' languages, by state; the rest are a Spanish lesson in English. */
    private val replyLanguages =
        mapOf(
            "reply-japanese" to "japanese",
            "reply-same-language" to "sameLanguage",
        )

    private fun at(
        steps: List<LessonStep>,
        vararg actions: LessonAction,
    ): LessonPlayerState {
        val started =
            reduce(
                LessonPlayerState.initial(LESSON_ID, steps, now = 0),
                LessonAction.RunStarted(RUN_ID, emptyList(), HyperdriveStart(emptySet(), 0), Instant.parse("2026-10-28T10:00:00Z")),
                0,
            )
        return actions.fold(started) { state, action -> reduce(state, action, 0) }
    }

    private fun checked(
        answer: LessonAnswer,
        right: Boolean,
        feedback: String,
        correctAnswer: String? = null,
    ) = arrayOf(
        LessonAction.SelectAnswer("s", answer),
        LessonAction.CheckStarted("s"),
        LessonAction.CheckResolved(
            "s",
            checkResult(right, feedback, correctAnswer = correctAnswer).toStepResult(null),
            counts = true,
        ),
    )

    private val alternatives =
        ReplyFixtures.steps("italian").take(2).let { (first, next) ->
            listOf(ReplyFixtures.withAlternative(first, "Per", "Firenze."), ReplyFixtures.withAlternative(next, "Solo", "andata."))
        }
    private val sentFirst = replyChecked("italian", 0, listOf("per", "Firenze."), right = true, correctAnswer = "Un biglietto per Firenze.")

    private val states: List<Triple<String, List<LessonStep>, Array<LessonAction>>> =
        screens.map { (name, steps) -> Triple(name, steps, emptyArray<LessonAction>()) } +
            listOf(
                Triple("listening-cant-listen", listOf(listening("s", audioUrl = "https://blob.test/s.mp3")), emptyArray()),
                Triple(
                    "listening-right",
                    listOf(listening("s", audioUrl = "https://blob.test/s.mp3")),
                    checked(LessonAnswer.Listening(listOf("I", "see", "a", "cat.")), true, "Veo means I see."),
                ),
                Triple("spoken", listOf(spokenWithListening), emptyArray()),
                Triple("spoken-heard-instead", listOf(spokenWithListening), emptyArray()),
                Triple("spoken-cant-talk-or-listen", listOf(spokenWithListening), emptyArray()),
                Triple(
                    "translation-picked",
                    listOf(translation("s")),
                    arrayOf(LessonAction.SelectAnswer("s", LessonAnswer.Translation("w-1"))),
                ),
                Triple(
                    "reading-wrong",
                    listOf(reading("s")),
                    checked(LessonAnswer.Reading(listOf("veo", "Yo", "un", "gato.")), false, "The subject comes first.", "Yo veo un gato."),
                ),
                Triple(
                    "reading-right-other-order",
                    listOf(otherOrderReading),
                    arrayOf(
                        LessonAction.SelectAnswer("s", LessonAnswer.Reading(listOf("Quando", "pioveva", "è", "arrivato", "l'autobus"))),
                        LessonAction.CheckStarted("s"),
                        LessonAction.CheckResolved(
                            "s",
                            checkResult(true, "Both orders say when the bus came.")
                                .toStepResult(null)
                                .copy(correctAnswer = "Quando pioveva l'autobus è arrivato"),
                            counts = true,
                        ),
                    ),
                ),
                Triple("fill-blank-right", listOf(fillBlank("s")), checked(LessonAnswer.FillBlank(listOf("pay")), true, "You pay rent.")),
                Triple("reply-first", reply("italian", 0), emptyArray()),
                Triple("reply-alternative-next", alternatives, sentFirst + LessonAction.Continue),
                Triple(
                    "reply-alternative-right",
                    alternatives,
                    sentFirst + LessonAction.Continue +
                        replyChecked("italian", 1, listOf("Solo", "andata,"), right = true, correctAnswer = "Solo andata, grazie."),
                ),
                Triple("reply-next", reply("italian", 1), emptyArray()),
                Triple(
                    "reply-building",
                    reply("italian", 1),
                    arrayOf(LessonAction.SelectAnswer(reply("italian", 1).single().id, LessonAnswer.Reply(listOf("Solo", "andata,")))),
                ),
                Triple("reply-right", reply("italian", 1), replyChecked("italian", 1, listOf("Solo", "andata,", "grazie."), right = true)),
                Triple(
                    "reply-first-miss",
                    reply("italian", 2),
                    replyChecked("italian", 2, listOf("Sì,", "la", "prendo."), right = false, correctAnswer = "Sì, lo prendo."),
                ),
                Triple(
                    "reply-second-miss",
                    reply("italian", 2),
                    replyChecked("italian", 2, listOf("Sì,", "la", "prendo."), right = false, correctAnswer = "Sì, lo prendo.") +
                        LessonAction.TryAgain +
                        replyChecked("italian", 2, listOf("Sì,", "lo", "prendi"), right = false, correctAnswer = "Sì, lo prendo."),
                ),
                Triple("reply-unchecked", reply("italian", 1), replyUnchecked("italian", 1, listOf("Solo", "andata,"))),
                Triple("reply-japanese", reply("japanese", 1), emptyArray()),
                Triple("reply-same-language", reply("sameLanguage", 1), emptyArray()),
                Triple(
                    "multiple-choice-wrong",
                    listOf(multipleChoice("s")),
                    checked(LessonAnswer.MultipleChoice("sofa"), false, "En la cama means on the bed.", "On the bed"),
                ),
            )

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        fold: Boolean = false,
        repliesOnly: Boolean = fold,
    ) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
        val cache = AppCache(session, scope)
        val drafts = DraftStore(temporary.newFolder(), scope)
        var index by mutableIntStateOf(0)
        val exits =
            object : LessonPlayerExits {
                override fun close() = Unit

                override fun open(route: AppRoute) = Unit

                override fun replace(route: AppRoute) = Unit
            }

        compose.setContent {
            val (shown, steps, actions) = states[index]
            val conversation = replyLanguages[shown] ?: "italian".takeIf { shown.startsWith("reply-") }
            val lesson =
                playable(steps).copy(
                    title = "Language practice",
                    language = conversation?.let(ReplyFixtures::language) ?: "en",
                    targetLanguage = conversation?.let(ReplyFixtures::targetLanguage) ?: "es",
                )
            val viewModel =
                viewModel(key = "screen-$index") {
                    LessonPlayerViewModel(
                        LESSON_ID,
                        null,
                        null,
                        LessonPlayerStore(FakeLessonPlayerApi(LessonLoad.Ready(lesson)), cache),
                        cache,
                        session,
                        TodayChoices(drafts),
                        drafts,
                        saved = SavedStateHandle(),
                    ).apply {
                        setCantTalk(shown in cantTalkStates)
                        setCantListen(shown in cantListenStates)
                    }
                }
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                CompositionLocalProvider(LocalSnackbarHostState provides SnackbarHostState(), LocalLessonSpeech provides previewSpeech()) {
                    key(
                        index,
                    ) { LessonPlayer(lesson, at(steps, *actions), LessonEnding(), viewModel, exits, rememberAppNavigator(), testTutor) }
                }
            }
        }
        if (fold) compose.unfoldBook(folds)
        states.indices.forEach { screen ->
            if (repliesOnly && !states[screen].first.startsWith("reply-")) return@forEach
            index = screen
            compose.waitForIdle()
            val state = states[screen].first
            write("$state-$name", compose.onRoot().captureRender().asAndroidBitmap())
            when (state) {
                "reading" -> {
                    compose.onNodeWithText("see").tapForRender()
                    compose.waitForIdle()
                    write("reading-meaning-$name", compose.captureScreenRender().asAndroidBitmap())
                }

                "reply-first" -> {
                    val exercise = (states[screen].second.single().content as StepContent.Language).exercise.toExercise()
                    val line = (exercise?.content as ExerciseContent.Reply).content.thread.last()
                    compose.onNode(hasText(line.text, substring = true)).tapForRender()
                    compose.waitForIdle()
                    write("reply-meaning-$name", compose.captureScreenRender().asAndroidBitmap())
                }

                "reply-building" -> {
                    listOf("grazie", "sola", "andato").forEach { compose.onAllNodesWithText(it).onLast().tapForRender() }
                    compose.waitForIdle()
                    write("reply-grown-$name", compose.onRoot().captureRender().asAndroidBitmap())
                }

                "reply-right", "reply-second-miss", "reply-alternative-right" -> {
                    compose.onNodeWithText(compose.activity.getString(R.string.verdict_explain)).tapForRender()
                    compose.waitForIdle()
                    write("$state-explain-$name", compose.captureScreenRender().asAndroidBitmap())
                }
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
