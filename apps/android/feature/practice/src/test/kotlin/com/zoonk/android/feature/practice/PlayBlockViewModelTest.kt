package com.zoonk.android.feature.practice

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiContract
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.feature.activities.play.PlayWork
import com.zoonk.android.feature.practice.block.PlayBlockViewModel
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayMark
import com.zoonk.api.models.PlayScore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.serialization.json.JsonElement
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

@OptIn(ExperimentalCoroutinesApi::class)
class PlayBlockViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = AuthenticatedSession(ANA, "token", "local")

    @get:Rule val folder = TemporaryFolder()

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    @Test
    fun aFinishedSetIsKeptUntilTheOnePlayedAgainIsFinishedToo() =
        runTest(dispatcher) {
            val drafts = DraftStore(folder.root, backgroundScope, dispatcher)
            drafts.follow { DraftsChange(ANA) }
            val draft = drafts.open(session, "play", PlayWork.serializer())
            val store = practiceStore(AppCache(FakeSession(session), backgroundScope), { blockDetail(emptyList()) })
            val viewModel = PlayBlockViewModel(practiceKey, store, draft)

            suspend fun keptAfter(
                notes: Int,
                isFinished: Boolean,
            ): Int? {
                viewModel.keep(PlayWork(listened = true, marks = listOf(List(notes) { PlayMark.HEARD })), isFinished)
                viewModel.flush()
                runCurrent()
                return draft.value
                    .first()
                    ?.marks
                    ?.first()
                    ?.size
            }

            assertEquals(1, keptAfter(notes = 1, isFinished = false))
            assertEquals(4, keptAfter(notes = 4, isFinished = true))
            assertEquals(4, keptAfter(notes = 2, isFinished = false))
            assertEquals(5, keptAfter(notes = 5, isFinished = true))
        }

    @Test
    fun aSetThisBuildCannotPlaySaysToUpdateInsteadOfFinishingWithNothingPlayed() =
        runTest(dispatcher) {
            suspend fun read(score: JsonElement): LoadState<*> {
                val detail = blockDetail(emptyList()).copy(play = ApiJson.decodeFromJsonElement(PlayScore.serializer(), score))
                val block = practiceStore(AppCache(FakeSession(session), backgroundScope), { detail }).blocks[practiceKey]
                block.load()
                runCurrent()
                return block.state.value
            }

            assertTrue(read(ApiContract.withKnown("PlayScore", "PlayScorePart.pace")) is LoadState.Loaded)
            assertTrue(read(ApiContract.withUnknown("PlayScore", "PlayScorePart.view")) is LoadState.Loaded)

            listOf(
                "PlayDrawing",
                "PlayDrawingHoles.holes.shape",
                "PlayPosition",
                "PlayScoreChord.quality",
                "PlayScorePart.pace",
                "PlayScoreStep",
            ).forEach { field ->
                assertEquals(field, LoadState.Failed(ApiError.UpdateNeeded), read(ApiContract.withUnknown("PlayScore", field)))
            }
        }
}
