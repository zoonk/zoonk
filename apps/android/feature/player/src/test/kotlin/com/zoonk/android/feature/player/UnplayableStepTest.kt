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
import com.zoonk.android.feature.player.engine.PrimaryLabel
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

/** A screen newer than the app no longer refuses the lesson: the learner passes it, and completion says it couldn't be shown. */
@RunWith(AndroidJUnit4::class)
@OptIn(ExperimentalCoroutinesApi::class)
class UnplayableStepTest {
    @get:Rule val folder = TemporaryFolder()
    private val dispatcher = StandardTestDispatcher()
    private val sessions = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))

    @Before fun main() = Dispatchers.setMain(dispatcher)

    @After fun reset() = Dispatchers.resetMain()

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
            val cache = AppCache(sessions, backgroundScope)
            val drafts = DraftStore(folder.newFolder(), backgroundScope, dispatcher)
            drafts.follow { DraftsChange("ana") }
            val player =
                LessonPlayerViewModel(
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
}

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
