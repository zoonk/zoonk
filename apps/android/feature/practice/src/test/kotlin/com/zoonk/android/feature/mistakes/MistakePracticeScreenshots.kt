package com.zoonk.android.feature.mistakes

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.activities.PracticeFixtures
import com.zoonk.android.feature.player.language.ReplyFixtures
import com.zoonk.android.feature.practice.IDEAS_LESSON
import com.zoonk.android.feature.practice.asksZu
import com.zoonk.android.feature.practice.signedInApp
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.feature.tutor.FakeTutorApi
import com.zoonk.android.feature.tutor.TutorAnswerEvent
import com.zoonk.android.feature.tutor.TutorThreadKey
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.MistakePracticeFeedback
import com.zoonk.api.models.MistakePracticeProgress
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.flowOf
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.util.ReflectionHelpers
import java.io.File

/**
 * Review screenshots of mistakes practice, written only on demand:
 * `./gradlew :feature:practice:testDebugUnitTest --tests '*MistakePracticeScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MistakePracticeScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private val lesson =
        JsonObject(
            mapOf(
                "id" to JsonPrimitive(IDEAS_LESSON),
                "ideas" to
                    JsonArray(
                        listOf(
                            "A planet orbits a star and has cleared its path.",
                            "Moons orbit planets, not stars.",
                            "Mars is the fourth planet from the Sun.",
                        ).map(::JsonPrimitive),
                    ),
                "title" to JsonPrimitive("What makes a planet"),
            ),
        )

    private val passage =
        JsonObject(
            mapOf(
                "count" to JsonPrimitive(1),
                "id" to JsonPrimitive("6b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"),
                "kind" to JsonPrimitive("text"),
                "listening" to JsonNull,
                "position" to JsonPrimitive(0),
                "source" to JsonPrimitive("Adapted from IBGE"),
                "text" to
                    JsonPrimitive(
                        "Recife grew along its rivers. Merchants built warehouses where the tide reached, and the port tied the city to the sea for three centuries.",
                    ),
                "title" to JsonPrimitive("The port of Recife"),
                "visual" to JsonNull,
            ),
        )

    private fun planet(vararg fields: Pair<String, Any?>) = practiceQuestion(PLANET, "question" to "Which is a planet?", *fields)

    private fun show(
        name: String,
        drill: JsonObject = drill("retry"),
        dark: Boolean = false,
        vararg questions: JsonObject = arrayOf(planet()),
        play: () -> Unit = {},
        fold: Boolean = false,
        entry: JsonObject? = null,
        feedback: () -> MistakePracticeFeedback = {
            practiceFeedback(isCorrect = true, fixed = true, fixedMistakeIds = listOf(FIRST_MISTAKE))
        },
        hasMorePractice: Boolean = false,
        block: Boolean = false,
        finish: suspend (com.zoonk.api.models.MistakePracticeFinishInput) -> com.zoonk.api.models.MistakePracticeCompletion = {
            completion(correct = 1, total = 2, hasMorePractice = hasMorePractice)
        },
        signedIn: Boolean = false,
        sheet: Boolean = false,
        progress: List<MistakePracticeProgress> = emptyList(),
    ) {
        val app =
            if (signedIn) {
                rule.signedInApp(
                    rule.activity,
                    TutorThreadKey.Lesson(IDEAS_LESSON),
                    TutorThreadKey.Item(PLANET, FIRST_MISTAKE),
                    TutorThreadKey.Step(REPLAYED_LESSON, REPLAYED_STEP, FIRST_MISTAKE),
                )
            } else {
                AppContainer.preview(rule.activity)
            }
        if (signedIn) {
            val buddy =
                FakeTutorApi().apply {
                    answers = {
                        flowOf(TutorAnswerEvent.Text("Earth goes around the Sun. Our Moon goes around Earth."), TutorAnswerEvent.Finish)
                    }
                }
            ReflectionHelpers.setField(app.tutor, "api", buddy)
        }
        val api =
            FakeMistakesApi(
                practice(
                    entry ?: practiceEntry(FIRST_MISTAKE, *questions, drill = drill, ideasFirst = drill["lesson"] != JsonNull),
                ).copy(progress = progress),
                answer = { feedback() },
                finish = finish,
            )
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession(ANA, "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val viewModel =
            if (block) {
                practiceViewModel(
                    cache,
                    api,
                    key = PracticeKey(goalId = null, blockId = java.util.UUID.randomUUID()),
                    leadsOn = true,
                )
            } else {
                practiceViewModel(cache, api)
            }
        viewModel.started()

        rule.setContent {
            ZoonkTheme(darkTheme = dark) {
                val navigator = rememberAppNavigator()
                val state by viewModel.state.collectAsStateWithLifecycle()
                state?.let { PracticeRun(it, viewModel, app, navigator) }
            }
        }
        play()
        rule.waitForIdle()
        if (fold) rule.unfoldBook(folds)
        write(name, sheet)
    }

    private fun ask() {
        rule.onNode(asksZu()).tapForRender()
        rule.waitForIdle()
    }

    /** A day block whose mistakes are all gone: its completion is the only thing that marks the row, so it waits for it. */
    private fun emptyBlock(
        name: String,
        dark: Boolean = false,
        retried: Boolean = false,
        play: () -> Unit = {},
    ) {
        val api = FakeMistakesApi(practice(), finish = { throw ApiException(ApiError.Network) })
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession(ANA, "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val viewModel =
            practiceViewModel(
                cache,
                api,
                key = PracticeKey(goalId = null, blockId = java.util.UUID.randomUUID()),
                leadsOn = true,
            )
        viewModel.started()
        if (retried) {
            api.finish = { completion() }
            viewModel.retryFinish()
        }

        rule.setContent {
            ZoonkTheme(darkTheme = dark) {
                val navigator = rememberAppNavigator()
                val state by viewModel.state.collectAsStateWithLifecycle()
                state?.let { PracticeRun(it, viewModel, AppContainer.preview(rule.activity), navigator) }
            }
        }
        play()
        rule.waitForIdle()
        write(name)
    }

    private val answered =
        listOf(
            MistakePracticeProgress(
                java.util.UUID.fromString(SECOND_MISTAKE),
                disputed = false,
                fixed = 1,
                verdict = MistakePracticeProgress.Verdict.RIGHT,
            ),
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneResumed() =
        show(
            "practice-resumed",
            entry =
                practiceEntry(
                    FIRST_MISTAKE,
                    planet(),
                    practiceQuestion("3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5c"),
                    practiceQuestion("3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5d"),
                    practiceQuestion("3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5e"),
                    drill = drill("reteach", lesson),
                ),
            progress = answered,
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneResumedExplain() =
        show(
            "practice-resumed-explain",
            sheet = true,
            entry = practiceEntry(FIRST_MISTAKE, planet(), drill = drill("reteach", lesson)),
            progress = answered,
            play = {
                check()
                rule.onNodeWithText(appString(R.string.verdict_explain)).tapForRender()
                rule.waitForIdle()
                rule.onNodeWithText("What makes a planet").assertIsDisplayed()
            },
        )

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookResumedLesson() =
        show(
            "practice-resumed-lesson",
            entry = fixture("mistake-practice-lesson-entry"),
            fold = true,
            progress = answered,
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneEmptyBlockFailed() = emptyBlock("phone-empty-block-failed")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneEmptyBlockFailedDark() = emptyBlock("phone-empty-block-failed-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneEmptyBlockRetried() = emptyBlock("phone-empty-block-retried", retried = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDonePracticeAgainDark() {
        show("phone-done-again-dark", dark = true, play = ::playToEnd, hasMorePractice = true)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDoneDark() {
        show("phone-done-dark", dark = true, play = ::playToEnd)
    }

    private fun check() {
        rule.onNodeWithText("Mars", substring = true).tapForRender()
        rule.onNodeWithText(appString(R.string.practice_check)).tapForRender()
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() {
        show("mistakes-phone-answering")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneChecked() {
        show("mistakes-phone-checked", play = ::check)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneIdeas() {
        show("phone-ideas", drill = drill("reteach", lesson = lesson), signedIn = true)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneIdeasDarkLarge() {
        RuntimeEnvironment.setFontScale(2f)
        show("phone-ideas-dark-font200", drill = drill("reteach", lesson = lesson), dark = true, signedIn = true)
    }

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun mediumIdeas() = show("ideas-medium", drill = drill("reteach", lesson = lesson), signedIn = true)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-xhdpi")
    fun expandedIdeas() = show("ideas-expanded", drill = drill("reteach", lesson = lesson), signedIn = true)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-night-xhdpi")
    fun expandedIdeasDark() = show("ideas-expanded-dark", drill = drill("reteach", lesson = lesson), dark = true, signedIn = true)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-xhdpi")
    fun expandedIdeasLarge() {
        RuntimeEnvironment.setFontScale(2f)
        show("ideas-expanded-font200", drill = drill("reteach", lesson = lesson), signedIn = true)
    }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-xhdpi")
    fun expandedIdeasHelpAsked() =
        show("ideas-help-asked", drill = drill("reteach", lesson = lesson), signedIn = true, play = {
            rule.onNodeWithText(appString(R.string.tutor_suggest_simpler)).tapForRender()
            rule.waitForIdle()
        })

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookIdeas() = show("ideas-fold", drill = drill("reteach", lesson = lesson), fold = true, signedIn = true)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-xhdpi")
    fun expandedIdeasGuest() = show("ideas-expanded-guest", drill = drill("reteach", lesson = lesson))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneIdeasBeforeLessonStep() =
        show(
            "phone-ideas-lesson-step",
            entry = fixture("mistake-practice-lesson-entry", "drill" to drill("reteach", lesson = lesson), "ideasFirst" to true),
            signedIn = true,
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneIdeasAsk() = show("sheet-ideas", drill = drill("reteach", lesson = lesson), signedIn = true, sheet = true, play = ::ask)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneQuestionAsk() = show("sheet-question", signedIn = true, sheet = true, play = ::ask)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneAnswerAsk() =
        show("sheet-answer", signedIn = true, sheet = true, play = {
            check()
            ask()
        })

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneAnswerAskDarkLarge() {
        RuntimeEnvironment.setFontScale(2f)
        show("sheet-answer-dark-font200", dark = true, signedIn = true, sheet = true, play = {
            check()
            ask()
        })
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLessonStepAsk() =
        show("sheet-lesson-step", entry = fixture("mistake-practice-lesson-entry"), signedIn = true, sheet = true, play = ::ask)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneNoGuessing() {
        show("phone-no-guessing", drill = drill("noGuessing"))
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneRightOnTheDayOfTheMiss() {
        show("phone-same-day-right", play = ::check, feedback = { practiceFeedback(requiresLaterDay = true) })
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneRightOnTheDayOfTheMissDarkLarge() {
        RuntimeEnvironment.setFontScale(2f)
        show("phone-same-day-right-dark-font200", dark = true, play = ::check, feedback = { practiceFeedback(requiresLaterDay = true) })
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneDonePracticeAgain() {
        show("phone-done-again", play = ::playToEnd, hasMorePractice = true)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneDoneSameDayNothingCounted() {
        show(
            "phone-done-same-day",
            play = ::playToEnd,
            feedback = { practiceFeedback(requiresLaterDay = true) },
            finish = { completion(correct = 0, total = 0) },
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneBlockDone() = show("mistakes-phone-block-done", play = ::playToEnd, block = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneBlockDoneDark() = show("phone-block-done-dark", dark = true, play = ::playToEnd, block = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneBlockNotSaved() =
        show("phone-block-not-saved", play = ::playToEnd, block = true, finish = { throw ApiException(ApiError.Network) })

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneBlockNotSavedDarkLarge() {
        RuntimeEnvironment.setFontScale(2f)
        show(
            "phone-block-not-saved-dark-font200",
            dark = true,
            play = ::playToEnd,
            block = true,
            finish = { throw ApiException(ApiError.Network) },
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneDone() {
        show("phone-done", play = ::playToEnd)
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookDone() {
        show("mistakes-book-done", fold = true, play = ::playToEnd)
    }

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookDone() {
        show("mistakes-small-book-done", fold = true, play = ::playToEnd)
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookDoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show("mistakes-book-done-font200", fold = true, play = ::playToEnd)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun needsUpdatePhone() = show("needs-update-phone", entry = unplayableLessonEntry())

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun needsUpdateDarkLarge() {
        RuntimeEnvironment.setFontScale(2f)
        show("needs-update-dark-font200", dark = true, entry = unplayableLessonEntry())
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun needsUpdateBook() = show("needs-update-book", fold = true, entry = unplayableLessonEntry())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun needsUpdateBlock() = show("needs-update-block", entry = unplayableLessonEntry(), block = true)

    @Test
    @Config(qualifiers = "pt-rBR-w390dp-h844dp-xhdpi")
    fun phonePractice() = show("notebook", entry = replay("activity", PracticeFixtures.ohmsLaw.jsonObject))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun originalLessonPhone() = show("original-lesson-phone", entry = fixture("mistake-practice-lesson-entry"))

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun originalLessonMedium() = show("original-lesson-medium", entry = fixture("mistake-practice-lesson-entry"))

    @Test
    @Config(qualifiers = "w1280dp-h900dp-xhdpi")
    fun originalLessonExpanded() = show("original-lesson-expanded", entry = fixture("mistake-practice-lesson-entry"))

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun originalLessonDarkLarge() {
        RuntimeEnvironment.setFontScale(2f)
        show("original-lesson-dark-font200", dark = true, entry = fixture("mistake-practice-lesson-entry"))
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun originalLessonFold() = show("original-lesson-fold", fold = true, entry = fixture("mistake-practice-lesson-entry"))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun originalLessonTyped() =
        show(
            "original-lesson-typed",
            entry =
                replay(
                    "typedAnswer",
                    JsonObject(
                        mapOf(
                            "basis" to JsonNull,
                            "keyPoints" to JsonArray(listOf(JsonPrimitive("An original idea"))),
                            "question" to JsonPrimitive("Explain the original idea"),
                            "sampleAnswer" to JsonPrimitive("Original sample answer"),
                        ),
                    ),
                ),
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun longSampleAnswerInPlace() {
        val sample =
            "A cloud forms when moist air rises and cools. Water vapor then condenses on tiny particles in the air, " +
                "creating droplets that scatter light and become visible."
        val feedback = readingFeedback(isCorrect = false)
        show(
            "long-mistake-sample-bar",
            entry =
                replay(
                    "typedAnswer",
                    buildJsonObject {
                        put("basis", JsonNull)
                        put("keyPoints", JsonArray(emptyList()))
                        put("question", JsonPrimitive("Why does a cloud form?"))
                        put("sampleAnswer", JsonPrimitive(sample))
                    },
                ),
            feedback = {
                feedback.copy(
                    lessonResult = feedback.lessonResult?.copy(checked = false, correctAnswer = sample, feedback = null),
                )
            },
            play = {
                rule.onNodeWithText(appString(R.string.questions_dont_know_yet)).tapForRender()
                rule.onNodeWithText(appString(R.string.player_verdict_sample_answer)).assertIsDisplayed()
                rule.onNodeWithText(sample).assertIsDisplayed()
                rule.onNodeWithText(appString(R.string.verdict_explain)).assertDoesNotExist()
            },
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun originalLessonSpoken() =
        show(
            "original-lesson-spoken",
            entry =
                replay(
                    "spokenAnswer",
                    JsonObject(
                        mapOf(
                            "language" to JsonPrimitive("en"),
                            "prompt" to JsonPrimitive("Ask about the rent."),
                            "targetText" to JsonPrimitive("How much is the rent?"),
                            "translation" to JsonPrimitive("Quanto é o aluguel?"),
                        ),
                    ),
                ),
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun originalLessonListening() = show("original-lesson-listening", entry = listeningReplay())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun originalLessonCantListen() =
        show("original-lesson-cant-listen", entry = listeningReplay(), play = {
            rule.onNodeWithContentDescription(appString(R.string.feedback_more)).tapForRender()
            rule.onNodeWithText(appString(R.string.player_cant_listen_now)).tapForRender()
        })

    @Test
    @Config(qualifiers = "w1280dp-h900dp-xhdpi")
    fun originalLessonListeningExpanded() = show("original-lesson-listening-expanded", entry = listeningReplay())

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun originalLessonReplyExpanded() {
        val entry = fixture("mistake-practice-lesson-entry")
        val lesson = entry.getValue("lesson").jsonObject
        val replay =
            lesson +
                mapOf(
                    "step" to ReplyFixtures.turn("italian", 1),
                    "language" to JsonPrimitive("en"),
                    "targetLanguage" to JsonPrimitive("it"),
                )
        show("original-lesson-reply-expanded", entry = JsonObject(entry + ("lesson" to JsonObject(replay))))
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun replyReplayUnchecked() {
        val entry = fixture("mistake-practice-lesson-entry")
        val lesson = entry.getValue("lesson").jsonObject
        val replay =
            lesson +
                mapOf(
                    "step" to ReplyFixtures.turn("italian", 1),
                    "language" to JsonPrimitive("en"),
                    "targetLanguage" to JsonPrimitive("it"),
                )
        val feedback = readingFeedback(isCorrect = false, correctAnswer = "Solo andata, grazie.")
        show(
            "reply-replay-unchecked",
            entry = JsonObject(entry + ("lesson" to JsonObject(replay))),
            play = {
                listOf("solo", "andata").forEach { rule.onAllNodesWithText(it).onLast().tapForRender() }
                rule.onNodeWithText(appString(R.string.player_action_send)).tapForRender()
            },
            feedback = {
                feedback.copy(lessonResult = feedback.lessonResult?.copy(checked = false, isCorrect = false, feedback = null))
            },
        )
    }

    private fun listeningReplay(): JsonObject {
        val entry = fixture("mistake-practice-lesson-entry")
        val lesson = entry.getValue("lesson").jsonObject
        val step = lesson.getValue("step").jsonObject
        val bank =
            listOf("Quanto", "é", "o", "aluguel?", "custa", "renda").joinToString(",") {
                val tile = it.lowercase().removeSuffix("?")
                """{"audioUrl":null,"romanization":null,"translation":null,"word":"$it","tileWord":"$tile"}"""
            }
        val listening =
            Json.parseToJsonElement(
                """
                {"id":${step.getValue("id")},"kind":"listening","position":2,"skillId":${step.getValue("skillId")},"wordHints":null,
                 "exercise":{"content":{},"fillBlankOptions":[],"id":"00000000-0000-4000-8000-000000000001","kind":"listening",
                  "matchColumnsRightItems":[],"position":0,"readingPromptWords":[],"sentenceWordOptions":[],"translationOptions":[],
                  "vocabularyOptions":[],"word":null,"wordBankOptions":[$bank],
                  "sentence":{"audioUrl":"https://blob.test/s.mp3","distractors":[],"explanation":null,"id":"s-1","ordersPending":false,
                   "otherSentenceOrders":[],"otherTranslationOrders":[],"readsItself":false,"romanization":null,"sentence":"How much is the rent?",
                   "translation":"Quanto é o aluguel?","translationDistractors":[]}}}
                """.trimIndent(),
            )
        return JsonObject(
            entry +
                (
                    "lesson" to
                        JsonObject(
                            lesson + mapOf("step" to listening, "language" to JsonPrimitive("pt"), "targetLanguage" to JsonPrimitive("en")),
                        )
                ),
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun wordBankReplayWithoutAnAnswer() {
        val entry = listeningReplay()
        val lesson = entry.getValue("lesson").jsonObject
        val exercise = lesson.getValue("step").jsonObject.getValue("exercise")
        val template =
            fixture("mistake-practice-lesson-entry")
                .getValue("lesson")
                .jsonObject
                .getValue("step")
                .jsonObject
        val spoken =
            JsonObject(
                template +
                    mapOf(
                        "kind" to JsonPrimitive("spokenAnswer"),
                        "content" to
                            Json.parseToJsonElement(
                                """{"language":"en","prompt":"Ask about the rent.","targetText":"How much is the rent?","translation":"Quanto é o aluguel?"}""",
                            ),
                        "listening" to exercise,
                    ),
            )
        show(
            "word-bank-replay-skipped",
            entry = JsonObject(entry + ("lesson" to JsonObject(lesson + ("step" to spoken)))),
            play = {
                rule.onNodeWithContentDescription(appString(R.string.feedback_more)).tapForRender()
                rule.onNodeWithText(appString(R.string.player_cant_talk_now)).tapForRender()
                rule.onNodeWithText("quanto").tapForRender()
                rule.onNodeWithText(appString(R.string.questions_dont_know_yet)).tapForRender()
            },
            feedback = { readingFeedback(isCorrect = false, correctAnswer = "How much is the rent?") },
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun wordBankReplayWrong() =
        show(
            "word-bank-replay-wrong",
            entry = readingReplay(),
            play = { buildAndCheck() },
            feedback = { readingFeedback(isCorrect = false, trap = "Spanish puts the subject first.") },
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun wordBankReplayFixed() =
        show(
            "word-bank-replay-fixed",
            entry = readingReplay(),
            play = { buildAndCheck(listOf("yo", "veo", "un", "gato")) },
            feedback = { readingFeedback(isCorrect = true) },
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun wordBankReplay() = show("word-bank-replay", entry = readingReplay())

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun wordBankReplayWrongDarkLarge() {
        RuntimeEnvironment.setFontScale(2f)
        show(
            "word-bank-replay-wrong-dark-font200",
            dark = true,
            entry = readingReplay(),
            play = { buildAndCheck() },
            feedback = { readingFeedback(isCorrect = false, trap = "Spanish puts the subject first.") },
        )
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun wordBankReplayWrongFold() =
        show(
            "word-bank-replay-wrong-fold",
            entry = readingReplay(),
            play = { buildAndCheck() },
            fold = true,
            feedback = { readingFeedback(isCorrect = false, trap = "Spanish puts the subject first.") },
        )

    @Test
    @Config(qualifiers = "w1280dp-h900dp-xhdpi")
    fun wordBankReplayWrongExpanded() =
        show(
            "word-bank-replay-wrong-expanded",
            entry = readingReplay(),
            play = { buildAndCheck() },
            feedback = { readingFeedback(isCorrect = false, trap = "Spanish puts the subject first.") },
        )

    private fun readingReplay(): JsonObject {
        val entry = fixture("mistake-practice-lesson-entry")
        val lesson = entry.getValue("lesson").jsonObject
        val step = lesson.getValue("step").jsonObject
        val word = { text: String ->
            JsonObject(
                mapOf(
                    "audioUrl" to JsonNull,
                    "romanization" to JsonNull,
                    "translation" to JsonNull,
                    "word" to JsonPrimitive(text),
                    "tileWord" to JsonPrimitive(text.lowercase().removeSuffix(".")),
                ),
            )
        }
        val prompt = { text: String, translation: String ->
            JsonObject(mapOf("translation" to JsonPrimitive(translation), "word" to JsonPrimitive(text)))
        }
        val sentence =
            JsonObject(
                mapOf(
                    "audioUrl" to JsonNull,
                    "distractors" to JsonArray(emptyList()),
                    "explanation" to JsonNull,
                    "id" to JsonPrimitive("s-1"),
                    "ordersPending" to JsonPrimitive(false),
                    "otherSentenceOrders" to JsonArray(emptyList()),
                    "otherTranslationOrders" to JsonArray(emptyList()),
                    "readsItself" to JsonPrimitive(false),
                    "romanization" to JsonNull,
                    "sentence" to JsonPrimitive("Yo veo un gato."),
                    "translation" to JsonPrimitive("I see a cat."),
                    "translationDistractors" to JsonArray(emptyList()),
                ),
            )
        val exercise =
            JsonObject(
                mapOf(
                    "content" to JsonObject(emptyMap()),
                    "fillBlankOptions" to JsonArray(emptyList()),
                    "id" to JsonPrimitive("00000000-0000-4000-8000-000000000001"),
                    "kind" to JsonPrimitive("reading"),
                    "matchColumnsRightItems" to JsonArray(emptyList()),
                    "position" to JsonPrimitive(0),
                    "readingPromptWords" to
                        JsonArray(listOf(prompt("I", "Yo"), prompt("see", "veo"), prompt("a", "un"), prompt("cat.", "gato"))),
                    "sentence" to sentence,
                    "sentenceWordOptions" to JsonArray(emptyList()),
                    "translationOptions" to JsonArray(emptyList()),
                    "vocabularyOptions" to JsonArray(emptyList()),
                    "word" to JsonNull,
                    "wordBankOptions" to JsonArray(listOf("un", "Yo", "gato.", "veo").map(word)),
                ),
            )
        val reading =
            JsonObject(
                mapOf(
                    "id" to step.getValue("id"),
                    "position" to step.getValue("position"),
                    "skillId" to step.getValue("skillId"),
                    "kind" to JsonPrimitive("reading"),
                    "exercise" to exercise,
                    "wordHints" to JsonNull,
                ),
            )
        val languageLesson = lesson + mapOf("step" to reading, "language" to JsonPrimitive("en"), "targetLanguage" to JsonPrimitive("es"))
        return JsonObject(entry + mapOf("lesson" to JsonObject(languageLesson), "drill" to drill("readCarefully")))
    }

    private fun readingFeedback(
        isCorrect: Boolean,
        trap: String? = null,
        correctAnswer: String = "Yo veo un gato.",
    ): MistakePracticeFeedback =
        decodeFixture(
            "mistake-practice-feedback",
            "isCorrect" to isCorrect,
            "fixed" to isCorrect,
            "fixedMistakeIds" to JsonArray(if (isCorrect) listOf(JsonPrimitive(FIRST_MISTAKE)) else emptyList()),
            "mistakeStatus" to if (isCorrect) "fixed" else "open",
            "trap" to trap,
            "lessonResult" to
                JsonObject(
                    mapOf(
                        "checked" to JsonPrimitive(true),
                        "correctAnswer" to JsonPrimitive(correctAnswer),
                        "corrections" to JsonArray(emptyList()),
                        "expected" to JsonNull,
                        "feedback" to JsonPrimitive(if (isCorrect) "That's the order." else "The subject comes first."),
                        "isCorrect" to JsonPrimitive(isCorrect),
                        "keyPoints" to JsonNull,
                        "savedMistake" to JsonPrimitive(false),
                        "score" to JsonPrimitive(if (isCorrect) 1 else 0),
                        "spelling" to JsonNull,
                    ),
                ),
        )

    private fun buildAndCheck(words: List<String> = listOf("veo", "yo", "un", "gato")) {
        words.forEach { rule.onAllNodesWithText(it).onLast().tapForRender() }
        rule.onNodeWithText(appString(R.string.practice_check)).tapForRender()
    }

    private fun replay(
        kind: String,
        content: JsonObject,
    ): JsonObject {
        val entry = fixture("mistake-practice-lesson-entry")
        val lesson = entry.getValue("lesson").jsonObject
        val step = lesson.getValue("step").jsonObject
        val original = JsonObject(step + mapOf("kind" to JsonPrimitive(kind), "content" to content))
        return JsonObject(entry + ("lesson" to JsonObject(lesson + ("step" to original))))
    }

    private fun playToEnd() {
        check()
        rule.onNodeWithText(appString(R.string.practice_continue)).tapForRender()
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLargeFontChecked() {
        RuntimeEnvironment.setFontScale(2f)
        show("mistakes-phone-font200-checked", play = ::check)
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletPassageBeside() {
        show("mistakes-tablet-passage", questions = arrayOf(planet("set" to passage)))
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneNothingToPractice() {
        rule.setContent { ZoonkTheme { NothingToPractice(onClose = {}) } }
        write("phone-nothing")
    }

    private fun write(
        name: String,
        sheet: Boolean = false,
    ) {
        val bitmap = (if (sheet) rule.onNode(isDialog()) else rule.onRoot()).captureRender().asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }

    private companion object {
        const val PLANET = "3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val REPLAYED_LESSON = "3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val REPLAYED_STEP = "4b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
    }
}
