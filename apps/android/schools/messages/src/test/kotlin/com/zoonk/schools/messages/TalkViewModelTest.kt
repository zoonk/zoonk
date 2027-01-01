package com.zoonk.schools.messages

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.android.data.value
import com.zoonk.schools.api.models.DeliveryState
import com.zoonk.schools.api.models.ListTalksOutputInner
import com.zoonk.schools.api.models.SeeThreadOutput
import com.zoonk.schools.api.models.SeeThreadOutputMessagesInner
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
import kotlin.time.Instant

private class FakeTalks : TalksApi {
    val opened = mutableListOf<UUID>()
    var rows = emptyList<ListTalksOutputInner>()
    val written = mutableListOf<Pair<String, UUID>>()
    var failure: ApiException? = null
    var gate = CompletableDeferred(Unit)

    override suspend fun talks(session: AuthenticatedSession): List<ListTalksOutputInner> = rows

    override suspend fun talk(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeThreadOutput = error("Not asked")

    override suspend fun opened(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ) {
        opened += deliveryId
    }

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

    private suspend fun TestScope.store(): TalksStore {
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
        return TalksStore(api, AppCache(sessions, backgroundScope))
    }

    private suspend fun TestScope.write(handle: SavedStateHandle = SavedStateHandle()): TalkViewModel =
        TalkViewModel(store(), UUID.randomUUID(), handle)

    @Test
    fun `reading an older question clears the newest row for those children alone`() =
        runTest {
            val store = store()
            val older = message()
            val newer = message().copy(isOpened = true)
            val row =
                ListTalksOutputInner(
                    at = newer.at,
                    audience = null,
                    childIds = emptyList(),
                    children = emptyList(),
                    id = newer.deliveryId,
                    initials = null,
                    isMine = false,
                    isNew = true,
                    language = "en",
                    name = "Grace",
                    relation = null,
                    schoolId = "school",
                    withId = null,
                    words = newer.words,
                )
            api.rows = listOf(row, row.copy(id = UUID.randomUUID().toString()))
            store.talks.load()
            store.read(
                SeeThreadOutput(
                    canWrite = true,
                    children = emptyList(),
                    className = null,
                    id = UUID.randomUUID().toString(),
                    isFamily = true,
                    messages = listOf(older, newer),
                    other = null,
                    schoolId = row.schoolId,
                    timeZone = "UTC",
                ),
            )
            assertEquals(listOf(UUID.fromString(older.deliveryId)), api.opened)
            assertEquals(
                listOf(false, true),
                store.talks.state.value.value
                    ?.map { it.isNew },
            )
        }

    @Test
    fun `earlier never hides an unread message or a question still waiting`() {
        val read = List(12) { message().copy(isOpened = true) }
        assertEquals(6, firstShown(read, emptySet()))
        assertEquals(0, firstShown(read.take(7), emptySet()))
        assertEquals(3, firstShown(read, setOf(read[3].deliveryId)))
        assertEquals(0, firstShown(read.take(1) + message() + read.drop(2), emptySet()))
    }

    private fun message() =
        SeeThreadOutputMessagesInner(
            answer = null,
            answeredAt = null,
            at = Instant.parse("2026-04-03T13:00:00Z"),
            choices = emptyList(),
            deliveryId = UUID.randomUUID().toString(),
            hasVoice = false,
            id = UUID.randomUUID().toString(),
            isMine = false,
            isOpened = false,
            kind = "yesNo",
            language = "en",
            original = null,
            state = DeliveryState.SENT,
            title = "Field trip",
            words = "Can Ava join us?",
        )

    @Test
    fun `words that never got an answer are sent again as the same message, and stay until they're saved`() =
        runTest(UnconfinedTestDispatcher()) {
            val model = write()
            api.failure = ApiException(ApiError.Network)
            model.words.setTextAndPlaceCursorAtEnd("A cough since Monday")
            model.send()

            assertEquals("A cough since Monday", model.words.text.toString())
            assertEquals(TalkProblem.Failed, model.problem)

            api.failure = null
            model.send()

            assertEquals("", model.words.text.toString())
            assertNull(model.problem)
            assertEquals(api.written[0], api.written[1])

            model.words.setTextAndPlaceCursorAtEnd("A cough since Monday")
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
