package com.zoonk.android.feature.challenge

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.LoadState
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.Challenge
import com.zoonk.api.models.ChallengeGeneration
import com.zoonk.api.models.ChallengeStart
import com.zoonk.api.models.Generation
import com.zoonk.api.models.StudyBlockStart
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.datetime.LocalDate
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class ChallengeViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
    private val blockId = UUID.fromString("7b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b")
    private val sessionId = UUID.fromString("8b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b")
    private val starts = mutableListOf<StudyBlockStart>()
    private var reads = 0
    private var missing = false
    private var start: (StudyBlockStart) -> ChallengeStart = { ChallengeStart(blockId, sessionId) }
    private var write: () -> ChallengeGeneration = { ChallengeGeneration("gen-1", ChallengeGeneration.Status.GENERATING) }

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private val challenge: Challenge = decodeFixture("challenge")

    private fun TestScope.viewModel(saved: SavedStateHandle = SavedStateHandle()): ChallengeViewModel {
        val api =
            object : ChallengeApi {
                override suspend fun challenge(
                    session: AuthenticatedSession,
                    planItemId: UUID,
                    timeZone: String,
                ) = if (missing) throw ApiException(ApiError.NotFound) else challenge.also { reads++ }

                override suspend fun start(
                    session: AuthenticatedSession,
                    planItemId: UUID,
                    input: StudyBlockStart,
                ) = input.also(starts::add).let(start)

                override suspend fun writeQuestions(
                    session: AuthenticatedSession,
                    planItemId: UUID,
                ) = write()
            }
        val source =
            object : GenerationSource {
                override fun events(id: String): Flow<GenerationEvent> =
                    flowOf(
                        GenerationEvent(status = "completed", step = "writeChallengeQuestions"),
                        GenerationEvent(status = "completed", step = "challengeQuestionsReady"),
                    )

                override suspend fun status(id: String) = Generation.Status.COMPLETED
            }
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + dispatcher))
        return ChallengeViewModel(
            challenge.planItemId,
            "session",
            ChallengeStore(api, cache) {
                "UTC"
            },
            source,
        )
    }

    @Test
    fun aChallengeWithoutQuestionsWritesThemThenStarts() =
        runTest(dispatcher) {
            start = { input ->
                if (input.afterWriting == true) {
                    ChallengeStart(blockId, sessionId)
                } else {
                    throw ApiException(ApiError.Unavailable, "QUESTIONS_NEEDED", status = 409)
                }
            }
            val viewModel = viewModel()

            viewModel.start()
            advanceUntilIdle()

            assertEquals(listOf(false, true), starts.map { it.afterWriting })
            assertEquals(AppRoute.Checkpoint(blockId.toString(), sessionId.toString()), viewModel.ui.value.opening)
        }
}
