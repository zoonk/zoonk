package com.zoonk.schools.messages

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.schools.api.models.ListTalksOutputInner
import com.zoonk.schools.api.models.SeeThreadOutput
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.TalksApi
import com.zoonk.schools.data.TalksStore
import com.zoonk.schools.data.who
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import java.util.UUID

private class FakeTalks : TalksApi {
    val written = mutableListOf<Pair<String, UUID>>()
    var failure: ApiException? = null
    var gate = CompletableDeferred(Unit)

    override suspend fun talks(session: AuthenticatedSession): List<ListTalksOutputInner> = emptyList()

    override suspend fun talk(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeThreadOutput = error("Not asked")

    override suspend fun opened(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ) = error("Not asked")

    override suspend fun write(
        session: AuthenticatedSession,
        deliveryId: UUID,
        words: String,
        key: UUID,
    ) {
        written += words to key
        gate.await()
        failure?.let { throw it }
    }

    override suspend fun voice(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): ByteArray = error("Not asked")
}

@OptIn(ExperimentalCoroutinesApi::class)
class TalkViewModelTest {
    private val api = FakeTalks()

    @Before
    fun setMain() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun resetMain() = Dispatchers.resetMain()

    private suspend fun TestScope.write(handle: SavedStateHandle = SavedStateHandle()): TalkViewModel {
        val people = FakeSessionApi(mutableMapOf("mara" to who("family", "Mara", "a")))
        val sessions =
            SchoolSessions(
                people,
                MemoryPeople(),
                backgroundScope,
                onChange = {},
                onLeft = {},
            ).apply { restore() }
        sessions.open(NewSession("mara", SessionKind.School))
        return TalkViewModel(TalksStore(api, AppCache(sessions, backgroundScope)), UUID.randomUUID(), handle)
    }

    @Test
    fun `words that never got an answer are sent again as the same message, and stay until they're saved`() =
        runTest(UnconfinedTestDispatcher()) {
            val model = write()
            api.failure = ApiException(ApiError.Network)
            model.words.setTextAndPlaceCursorAtEnd("She has a cough")
            model.send()

            assertEquals("She has a cough", model.words.text.toString())
            assertEquals(TalkProblem.Failed, model.problem)

            api.failure = null
            model.send()

            assertEquals("", model.words.text.toString())
            assertNull(model.problem)
            assertEquals(api.written[0], api.written[1])

            model.words.setTextAndPlaceCursorAtEnd("She has a cough")
            model.send()
            assertNotEquals(api.written[1].second, api.written[2].second)
        }

    @Test
    fun `a message on its way as Android closed the app is the same one when it's sent again`() =
        runTest(UnconfinedTestDispatcher()) {
            val handle = SavedStateHandle()
            val closed = write(handle)
            api.gate = CompletableDeferred()
            closed.words.setTextAndPlaceCursorAtEnd("Thank you")
            closed.send()

            api.gate = CompletableDeferred(Unit)
            val model = write(handle)
            model.words.setTextAndPlaceCursorAtEnd("Thank you")
            model.send()
            assertEquals(api.written[0], api.written[1])
        }

    @Test
    fun `two taps send one message, and what's typed meanwhile isn't lost`() =
        runTest(UnconfinedTestDispatcher()) {
            val model = write()
            api.gate = CompletableDeferred()
            model.words.setTextAndPlaceCursorAtEnd("Thank you")
            model.send()
            model.send()
            model.words.setTextAndPlaceCursorAtEnd("Thank you. One more thing")
            api.gate.complete(Unit)

            assertEquals(1, api.written.size)
            assertEquals("Thank you. One more thing", model.words.text.toString())
        }
}
