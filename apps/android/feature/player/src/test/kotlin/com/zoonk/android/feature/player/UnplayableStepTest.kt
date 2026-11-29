package com.zoonk.android.feature.player

import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.player.engine.CompletionStatus
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonRun
import com.zoonk.android.feature.player.engine.PrimaryLabel
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

/**
 * A screen newer than the app no longer refuses the lesson: the learner passes it, and completion says it couldn't be shown. An
 * answer newer than the app, given on the web, no longer stops the run from coming back.
 */
@RunWith(AndroidJUnit4::class)
@OptIn(ExperimentalCoroutinesApi::class)
class UnplayableStepTest {
    @get:Rule val folder = TemporaryFolder()
    private val dispatcher = StandardTestDispatcher()
    private val sessions = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))

    @Before fun main() = Dispatchers.setMain(dispatcher)

    @After fun reset() = Dispatchers.resetMain()

    private suspend fun TestScope.player(
        api: FakeLessonPlayerApi,
        lesson: PlayableLesson,
    ): LessonPlayerViewModel {
        val cache = AppCache(sessions, backgroundScope)
        val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
        drafts.follow { DraftsChange("ana") }
        return LessonPlayerViewModel(
            lessonId = LESSON_ID,
            studySessionId = null,
            firstAnswer = null,
            tapped = true,
            store = LessonPlayerStore(api, cache),
            cache = cache,
            sessions = sessions,
            choices = TodayChoices(drafts),
            drafts = drafts,
            saved = SavedStateHandle(),
        ).also { it.open(lesson) }
    }

    @Test fun aCodeRunnerInALanguageTheAppLacksAndAKindItDoesntKnowArePassedAndNamedAtCompletion() =
        runTest(dispatcher) {
            val lesson =
                playable(
                    listOf(
                        explanationStep("first"),
                        ApiJson.decodeFromString<PlayableLibraryStep>(GO_RUNNER).toLessonStep(1),
                        ApiJson.decodeFromString<PlayableLibraryStep>(FUTURE_KIND).toLessonStep(2),
                    ),
                )
            val api = FakeLessonPlayerApi(LessonLoad.Ready(lesson))
            val player = player(api, lesson)
            advanceUntilIdle()

            for (id in listOf(GO_RUNNER_ID, FUTURE_KIND_ID)) {
                player.dispatch(LessonAction.Continue)
                val shown = requireNotNull(player.state.value)
                assertEquals(StepContent.Unsupported(id), shown.currentStep?.content)
                assertEquals(PrimaryLabel.Continue, shown.screen().primary?.label)
            }

            player.dispatch(LessonAction.Continue)
            advanceUntilIdle()

            val finished = requireNotNull(player.state.value)
            assertEquals(LessonPhase.Completed, finished.phase)
            assertEquals(CompletionStatus.Saved, finished.completion?.status)
            assertEquals(listOf(listOf(GO_RUNNER_ID, FUTURE_KIND_ID)), api.unplayableSent)
        }

    @Test fun aRunAnsweredElsewhereWithAnswersTheAppCantReadResumesWithTheirVerdicts() =
        runTest(dispatcher) {
            val lesson =
                playable(
                    listOf(
                        explanationStep("first"),
                        ApiJson.decodeFromString<PlayableLibraryStep>(GO_RUNNER).toLessonStep(1),
                        ApiJson.decodeFromString<PlayableLibraryStep>(FUTURE_KIND).toLessonStep(2),
                        checkStep(CHECK_ID),
                    ),
                )
            val api = FakeLessonPlayerApi(LessonLoad.Ready(lesson))
            api.runAnswers =
                listOf(
                    runAnswerJson(GO_RUNNER_ID, false, answer = """{"kind":"activity","answer":{"kind":"futureCanvas","cells":[1]}}"""),
                    runAnswerJson(FUTURE_KIND_ID, true, answer = """{"kind":"futureQuestion","value":3}"""),
                    runAnswerJson(CHECK_ID, true, answer = """{"kind":"check","optionId":"right"}"""),
                ).joinToString(",", "[", "]")
            val player = player(api, lesson)
            advanceUntilIdle()

            val resumed = requireNotNull(player.state.value)
            assertTrue(resumed.run is LessonRun.Started)
            assertEquals(mapOf(GO_RUNNER_ID to false, FUTURE_KIND_ID to true, CHECK_ID to true), resumed.firstVerdicts)
            assertEquals(false, resumed.results[GO_RUNNER_ID]?.isCorrect)
            assertEquals(true, resumed.results[FUTURE_KIND_ID]?.isCorrect)
            assertEquals(mapOf(CHECK_ID to LessonAnswer.Check("right")), resumed.answers)
        }
}

private const val CHECK_ID = "00000000-0000-4000-8000-000000000004"

private const val GO_RUNNER_ID = "00000000-0000-4000-8000-000000000002"

private val GO_RUNNER =
    """
    {"id":"$GO_RUNNER_ID","position":1,"imagePending":false,"kind":"activity",
     "content":{"template":"codeRunner","prompt":"Run","check":{"kind":"interaction","explanation":"Output"},
     "fields":{"language":"go","editableLines":[1],"expectedOutput":"1","mistakes":[],
     "starterCode":"fmt.Println(0)","solution":"fmt.Println(1)"}}}
    """.trimIndent()

private const val FUTURE_KIND_ID = "00000000-0000-4000-8000-000000000003"

private val FUTURE_KIND = """{"id":"$FUTURE_KIND_ID","position":2,"kind":"futureQuestion","content":{}}"""
