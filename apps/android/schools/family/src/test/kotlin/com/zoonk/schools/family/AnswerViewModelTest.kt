package com.zoonk.schools.family

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.schools.api.models.AnswerMessageInput
import com.zoonk.schools.api.models.AnswerMessageOutput
import com.zoonk.schools.api.models.BookMeetingInput
import com.zoonk.schools.api.models.BookTogetherInput
import com.zoonk.schools.api.models.HearMyAnswerOutput
import com.zoonk.schools.api.models.SeeMeetingTimesOutput
import com.zoonk.schools.api.models.SeeMessageOutput
import com.zoonk.schools.api.models.SendAnswerFileOutput
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.FamilyMessages
import com.zoonk.schools.data.FamilyMessagesApi
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.who
import com.zoonk.schools.files.FileToSend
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
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import java.util.UUID

private class FakeAnswers : FamilyMessagesApi {
    val answered = mutableListOf<Pair<AnswerMessageInput, UUID>>()
    var next = AnswerMessageOutput.Next.KNOWN
    var failure: ApiException? = null
    var gate = CompletableDeferred(Unit)
    var isLineUp = true
    var stored = 0

    override suspend fun answer(
        session: AuthenticatedSession,
        answer: AnswerMessageInput,
        key: UUID,
    ): AnswerMessageOutput.Next {
        answered += answer to key
        gate.await()
        failure?.let { throw it }
        return next
    }

    override suspend fun message(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeMessageOutput = error("Not asked")

    override suspend fun times(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeMeetingTimesOutput = error("Not asked")

    override suspend fun book(
        session: AuthenticatedSession,
        meeting: BookMeetingInput,
        key: UUID,
    ) = error("Not asked")

    override suspend fun bookTogether(
        session: AuthenticatedSession,
        meetings: BookTogetherInput,
        key: UUID,
    ) = error("Not asked")

    override suspend fun sendFile(
        session: AuthenticatedSession,
        deliveryId: UUID,
        file: FileToSend,
    ): SendAnswerFileOutput {
        if (!isLineUp) throw ApiException(ApiError.Network)
        return SendAnswerFileOutput("paper-${stored++}", "webp")
    }

    override suspend fun hear(
        session: AuthenticatedSession,
        deliveryId: UUID,
        voice: FileToSend,
    ): HearMyAnswerOutput = error("Not asked")

    override suspend fun opened(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ) = error("Not asked")

    override suspend fun stop(
        session: AuthenticatedSession,
        deliveryId: UUID,
        stops: Boolean,
        key: UUID,
    ) = error("Not asked")

    override suspend fun voice(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): ByteArray = error("Not asked")
}

@OptIn(ExperimentalCoroutinesApi::class)
class AnswerViewModelTest {
    private val api = FakeAnswers()

    @Before
    fun setMain() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun resetMain() = Dispatchers.resetMain()

    private suspend fun TestScope.model(): AnswerViewModel {
        val people = FakeSessionApi(mutableMapOf("mara" to who("family", "Mara", "a")))
        val sessions =
            SchoolSessions(people, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }
        sessions.open(NewSession("mara", SessionKind.School))
        val messages = FamilyMessages(api, AppCache(sessions, backgroundScope))
        return AnswerViewModel(messages, UUID.randomUUID(), SavedStateHandle(), recorder = { null })
    }

    @Test
    fun `one that never got an answer says so, and goes again as the same one`() =
        runTest(UnconfinedTestDispatcher()) {
            val model = model()
            api.failure = ApiException(ApiError.Network)
            model.choose("sick")
            assertEquals(AnswerProblem.NotSent, model.problem)
            assertNull(model.busy)

            api.failure = null
            model.choose("sick")
            assertNull(model.problem)
            assertEquals(api.answered[0], api.answered[1])

            // Another answer is another one, whatever became of the first.
            model.choose("later")
            assertEquals(
                2,
                api.answered
                    .map { it.second }
                    .distinct()
                    .size,
            )
        }

    @Test
    fun `somebody who left before the answer isn't taken to a page they didn't ask for`() =
        runTest(UnconfinedTestDispatcher()) {
            val model = model()
            api.next = AnswerMessageOutput.Next.LOOKING
            model.choose("unknown")
            assertNotNull(model.looking.value)
            model.looking.acted(Unit)

            api.gate = CompletableDeferred()
            model.choose("unknown")
            model.choose("sick")
            model.visit.end()
            api.gate.complete(Unit)

            assertNull(model.looking.value)
            assertEquals(2, api.answered.size)
        }

    @Test
    fun `words stay until the school has them`() =
        runTest(UnconfinedTestDispatcher()) {
            val model = model()
            api.failure = ApiException(ApiError.Unavailable)
            model.words.setTextAndPlaceCursorAtEnd("An aunt picked them up")
            model.say()
            assertEquals("An aunt picked them up", model.words.text.toString())

            api.failure = null
            model.say()
            assertEquals("", model.words.text.toString())
            assertEquals(
                "An aunt picked them up",
                api.answered
                    .last()
                    .first.words,
            )
        }

    @Test
    fun `a page that didn't get through stays to go again, as the one the school may have already`() =
        runTest(UnconfinedTestDispatcher()) {
            val model = model()
            val page = FileToSend("page.jpg", "image/jpeg", byteArrayOf(1))
            api.isLineUp = false
            model.sendPaper(UnsentPaper(page))
            assertEquals(AnswerProblem.FileNotSent, model.problem)
            assertEquals(listOf(page), model.unsent.map { it.file })

            // Kept by the school this time, but the answer that names it got lost.
            api.isLineUp = true
            api.failure = ApiException(ApiError.Network)
            model.sendAgain()
            assertEquals(1, model.unsent.size)

            api.failure = null
            model.sendAgain()
            assertEquals(emptyList<UnsentPaper>(), model.unsent)
            assertNull(model.problem)
            assertEquals(1, api.stored)
            assertEquals(
                1,
                api.answered
                    .map { it.first.file }
                    .distinct()
                    .size,
            )
        }
}
