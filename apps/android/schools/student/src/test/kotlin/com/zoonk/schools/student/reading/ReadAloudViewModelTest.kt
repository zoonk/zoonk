package com.zoonk.schools.student.reading

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.schools.api.models.FinishReadingOutput
import com.zoonk.schools.api.models.SeeReadAloudOutputMonthsInner
import com.zoonk.schools.data.ReadingApi
import com.zoonk.schools.data.ReadingStore
import com.zoonk.schools.data.ReadingTry
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.selects.select
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.UUID

private const val WORDS = 6

private class FakeReading : ReadingApi {
    val heard = mutableListOf<Int>()
    val failures = ArrayDeque<ApiException>()
    var finishes = 0

    /** How many words each piece gets them to. */
    var progress = listOf(3, WORDS)

    override suspend fun text(
        session: AuthenticatedSession,
        assignmentId: String,
    ) = null

    override suspend fun start(
        session: AuthenticatedSession,
        assignmentId: String,
    ): ReadingTry {
        failures.removeFirstOrNull()?.let { throw it }
        return ReadingTry(UUID.randomUUID(), UUID.randomUUID())
    }

    override suspend fun hear(
        session: AuthenticatedSession,
        reading: ReadingTry,
        number: Int,
        voice: ByteArray,
    ): Int {
        failures.removeFirstOrNull()?.let { throw it }
        heard += number
        return progress[number]
    }

    override suspend fun finish(
        session: AuthenticatedSession,
        reading: ReadingTry,
    ): FinishReadingOutput {
        finishes++
        return FinishReadingOutput(hardWords = listOf("harbor"), pace = 92)
    }
}

/** Says a piece each time it's asked to, and its last one when it's stopped. */
private class FakeMicrophone : Microphone {
    private val said = Channel<Unit>(Channel.UNLIMITED)
    private var stopped = CompletableDeferred<Unit>()
    var isOn = false

    override val level = 0.5f

    fun say() {
        said.trySend(Unit)
    }

    override suspend fun listen(onPiece: (FloatArray) -> Unit) {
        stopped = CompletableDeferred()
        isOn = true
        try {
            while (true) {
                val goesOn =
                    select {
                        stopped.onAwait { false }
                        said.onReceive { true }
                    }
                if (!goesOn) break
                onPiece(FloatArray(4))
            }
        } finally {
            isOn = false
        }
    }

    override fun stop() {
        stopped.complete(Unit)
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class ReadAloudViewModelTest {
    private val api = FakeReading()
    private val microphone = FakeMicrophone()

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun reading(use: suspend TestScope.(ReadAloudViewModel) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            val session = FakeSession(AuthenticatedSession("ana", "token", "local"))
            val model = ReadAloudViewModel("text", ReadingStore(api, AppCache(session, backgroundScope)), microphone)
            use(model)
        }

    @Test
    fun `the last word ends the reading by itself`() =
        reading { model ->
            model.start(WORDS)
            microphone.say()
            assertEquals(ReadingStep.Reading to 3, model.step to model.at)
            microphone.say()
            assertEquals(92L, model.result?.pace)
            assertEquals(1, api.finishes)
            assertFalse(microphone.isOn)
        }

    @Test
    fun `a piece lost on the way goes again, and one that never gets through ends it with nothing saved`() =
        reading { model ->
            model.start(WORDS)
            api.failures += ApiException(ApiError.Network)
            microphone.say()
            advanceTimeBy(1_000)
            assertEquals(listOf(0), api.heard)
            assertEquals(ReadingStep.Reading, model.step)

            repeat(4) { api.failures += ApiException(ApiError.Network) }
            microphone.say()
            advanceTimeBy(5_000)
            assertEquals(ReadingStep.Failed, model.step)
            assertEquals(0, api.finishes)
            assertFalse(microphone.isOn)
        }

    @Test
    fun `nobody is heard once the app leaves the screen`() =
        reading { model ->
            model.start(WORDS)
            assertTrue(microphone.isOn)
            model.leave()
            assertFalse(microphone.isOn)
            assertEquals(ReadingStep.Ready, model.step)
        }

    @Test
    fun `a child who read a lot today is told to rest, not that it failed`() =
        reading { model ->
            val details = JsonObject(mapOf("reason" to JsonPrimitive("enoughForToday")))
            api.failures += ApiException(ApiError.Unavailable, "REFUSED", 409, details)
            model.start(WORDS)
            assertEquals(ReadingStep.Enough, model.step)
        }

    @Test
    fun `months are drawn only when they grew`() {
        val months = listOf(SeeReadAloudOutputMonthsInner("2026-01", 70), SeeReadAloudOutputMonthsInner("2026-02", 80))
        assertEquals(listOf(70L, 80L, 92L), growthOf("2026-03", months, 92).map { it.pace })
        assertEquals(emptyList<SeeReadAloudOutputMonthsInner>(), growthOf("2026-03", months, 80))
        assertEquals(listOf(70L, 75L), growthOf("2026-02", months, 75).map { it.pace })
    }
}
