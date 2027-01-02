package com.zoonk.schools.student.tests

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionKind
import com.zoonk.android.feature.questions.Answer
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.SeeTestToTakeOutput
import com.zoonk.schools.api.models.TestQuestion
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.KeptThings
import com.zoonk.schools.data.MemoryFiles
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.OwnTestApi
import com.zoonk.schools.data.OwnTestStore
import com.zoonk.schools.data.SaidOnTest
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.ServerClock
import com.zoonk.schools.data.TestAnswerKind
import com.zoonk.schools.data.TestBeat
import com.zoonk.schools.data.Waiting
import com.zoonk.schools.data.WaitingChanges
import com.zoonk.schools.data.asQuestion
import com.zoonk.schools.data.who
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import kotlin.time.Instant

private const val WORK = "00000000-0000-4000-8000-0000000000a1"
private const val FIRST = "00000000-0000-4000-8000-000000000001"
private const val SECOND = "00000000-0000-4000-8000-000000000002"
private const val TEST = "00000000-0000-4000-8000-0000000000c1"

private val OFFLINE = ApiException(ApiError.Network)

/** The school's side of one test: it keeps the time and the last thing said about each question. */
private class FakeOwnTest(
    private val isFirst: Boolean = false,
) : OwnTestApi {
    var isOffline = false
    var isOver = false
    var leftMs = 1_700_000L
    var handedIn = 0
    val said = mutableListOf<Pair<String, Answer?>>()
    private val keys = mutableSetOf<String>()

    private fun reach() {
        if (isOffline) throw OFFLINE
    }

    private fun question(
        id: String,
        own: String?,
    ) =
        """{"context":null,"image":null,"visual":null,"citation":null,"entry":null,"format":"multipleChoice","heard":null,"key":null,"left":null,
        "options":["Earth","Mars"],"points":1,"question":"Which is red?","questionId":"$id","right":null,"select":null,"set":null,
        "skillId":null,"unit":null,"own":$own,"saidAt":${own?.let { "\"2026-03-02T10:00:00Z\"" }}}"""

    override suspend fun test(
        session: AuthenticatedSession,
        assignmentId: String,
    ): SeeTestToTakeOutput {
        reach()
        val asked = if (isFirst) listOf(FIRST) else listOf(FIRST, SECOND)
        val questions = asked.joinToString { question(it, own = null) }
        return ApiJson.decodeFromString(
            """{"isAgain":false,"isFirst":$isFirst,"isHeard":false,"isLarge":false,"minutes":30,"now":"2026-03-02T10:00:00Z",
                "open":{"leftMs":1800000,"questions":[$questions],"workId":"$WORK"},"questions":2,"seesResults":false,"signed":null,
                "state":"open","title":"Planets"}""",
        )
    }

    override suspend fun start(
        session: AuthenticatedSession,
        assignmentId: String,
    ) = reach()

    private fun beat(after: TestBeat.AfterAnswer?) =
        TestBeat(isOver, if (isOver) 0 else leftMs, Instant.parse("2026-03-02T10:01:40Z"), after)

    override suspend fun answer(
        session: AuthenticatedSession,
        key: String,
        said: SaidOnTest,
    ): TestBeat {
        reach()
        if (!isOver && keys.add(key)) this.said += said.questionId to said.answer
        val next = ApiJson.decodeFromString<TestQuestion>(question(SECOND, own = null)).asQuestion()
        return beat(TestBeat.AfterAnswer(next.takeIf { isFirst && said.questionId == FIRST }))
    }

    override suspend fun beat(
        session: AuthenticatedSession,
        workId: String,
    ): TestBeat {
        reach()
        return beat(after = null)
    }

    override suspend fun handIn(
        session: AuthenticatedSession,
        workId: String,
    ) {
        reach()
        handedIn++
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class OwnTestViewModelTest {
    private val files = MemoryFiles()
    private val people = MemoryPeople()

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    /** Opens the app on the test's page, on the same phone each time. */
    private fun open(
        api: FakeOwnTest,
        use: suspend TestScope.(OwnTestViewModel, WaitingChanges) -> Unit,
    ) = runTest(UnconfinedTestDispatcher()) {
        lateinit var store: OwnTestStore
        val sessions =
            SchoolSessions(
                FakeSessionApi(mutableMapOf("ana" to who("student", "Ana", "a"))),
                people,
                backgroundScope,
                onChange = {},
                onLeft = {},
            )
        val cache = AppCache(sessions, backgroundScope)
        val kind = TestAnswerKind(api) { workId, beat -> store.hear(workId, beat) }
        val kept = KeptThings(files)
        val waiting = WaitingChanges(listOf(kind), kept, sessions, backgroundScope, onWaiting = {})
        store = OwnTestStore(api, cache, kept, waiting, kind, ServerClock { testScheduler.currentTime })
        sessions.restore()
        if (sessions.current == null) sessions.open(NewSession("ana", SessionKind.School))
        waiting.load()

        val model = OwnTestViewModel(TEST, store, sessions) { testScheduler.currentTime }
        backgroundScope.launch { model.test.shown.collect { (it as? LoadState.Loaded)?.let { read -> model.take(read.value) } } }
        runCurrent()
        use(model, waiting)
    }

    private fun OwnTestViewModel.pick(index: Int) = say(checkNotNull(run?.question), Answer.Choice(index), isTyped = false)

    @Test
    fun `answers given with no signal reach the school once, after the app was closed`() {
        val api = FakeOwnTest()
        open(api) { model, _ ->
            // The first one gets there, and the phone still knows it when it opens again with no signal.
            model.pick(0)
            model.pick(1)
            api.isOffline = true
            model.goOn()
            model.pick(0)
            assertTrue(model.isUnsent)
            model.goOn()
            model.handIn()
            assertFalse(model.isOver)
        }
        // Nothing to ask of the school yet, and the test goes on where it was.
        open(api) { model, waiting ->
            assertEquals(mapOf(FIRST to Answer.Choice(1), SECOND to Answer.Choice(0)), model.run?.answers)
            assertEquals(2, model.run?.index)
            api.isOffline = false
            waiting.sendAll()
            assertEquals(listOf(FIRST to Answer.Choice(0), FIRST to Answer.Choice(1), SECOND to Answer.Choice(0)), api.said)
            assertFalse(model.isUnsent)

            model.handIn()
            assertTrue(model.isOver)
            assertEquals(1, api.handedIn)
        }
    }

    @Test
    fun `half a number typed isn't sent until they pause`() {
        val api = FakeOwnTest()
        open(api) { model, _ ->
            val question = checkNotNull(model.run?.question)
            model.say(question, Answer.Numeric(1.0), isTyped = true)
            advanceTimeBy(500)
            model.say(question, Answer.Numeric(12.0), isTyped = true)
            assertEquals(emptyList<Pair<String, Answer?>>(), api.said)
            advanceTimeBy(1_300)
            assertEquals(listOf(FIRST to Answer.Numeric(12.0)), api.said)
        }
    }

    @Test
    fun `a number they clear is taken back, and stays so when the test opens again`() {
        val api = FakeOwnTest()
        open(api) { model, _ ->
            val question = checkNotNull(model.run?.question)
            model.say(question, null, isTyped = true)
            advanceTimeBy(1_300)
            assertEquals(emptyList<Pair<String, Answer?>>(), api.said)
            model.say(question, Answer.Numeric(12.0), isTyped = true)
            advanceTimeBy(1_300)
            model.say(question, null, isTyped = true)
            assertEquals(listOf(false, false), model.run?.answered)
            advanceTimeBy(1_300)
            assertEquals(listOf(FIRST to Answer.Numeric(12.0), FIRST to null), api.said)
        }
        open(api) { model, _ -> assertEquals(emptyMap<String, Answer>(), model.run?.answers) }
    }

    @Test
    fun `the year's first test asks its next question from the answer, and waits for the line`() {
        val api = FakeOwnTest(isFirst = true)
        open(api) { model, _ ->
            model.pick(0)
            assertEquals(emptyList<Pair<String, Answer?>>(), api.said)
            api.isOffline = true
            model.goOn()
            assertEquals(FIRST, model.run?.question?.itemId)
            assertTrue(model.isUnsent)

            api.isOffline = false
            model.goOn()
            assertEquals(SECOND, model.run?.question?.itemId)
            assertEquals(1, model.run?.asked)
            assertEquals(listOf(FIRST to Answer.Choice(0)), api.said)
        }
    }

    @Test
    fun `a test that ended before an answer got there says so, once, and never that it's handed in`() {
        val api = FakeOwnTest()
        open(api) { model, waiting ->
            api.isOffline = true
            model.pick(0)
            api.isOffline = false
            api.isOver = true
            model.beat()
            assertTrue(model.isOver)
            assertTrue(model.hasLost)
            assertEquals(emptyList<Waiting<*>>(), waiting.listOwn())
            assertEquals(listOf("Planets"), waiting.refused.first().map { it.label })
        }
    }

    @Test
    fun `time the school gives back is theirs, and only its own end hands the test in`() {
        val api = FakeOwnTest()
        open(api) { model, _ ->
            model.pick(0)
            model.timeUp()
            assertFalse(model.isOver)
            assertEquals(0, api.handedIn)

            api.leftMs = 0
            model.timeUp()
            assertTrue(model.isOver)
            assertFalse(model.hasLost)
            assertEquals(1, api.handedIn)
        }
    }
}
