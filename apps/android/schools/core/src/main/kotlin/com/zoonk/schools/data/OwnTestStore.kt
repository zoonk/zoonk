package com.zoonk.schools.data

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.recode
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AnswerTestInput
import com.zoonk.schools.api.models.AnswerTestInputAnswer
import com.zoonk.schools.api.models.BeatTestInput
import com.zoonk.schools.api.models.HandInTestInput
import com.zoonk.schools.api.models.SeeTestToTakeInput
import com.zoonk.schools.api.models.SeeTestToTakeOutput
import com.zoonk.schools.api.models.StartTestInput
import com.zoonk.schools.api.models.TestQuestion
import com.zoonk.schools.api.models.TestQuestionOwn
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.put
import java.io.IOException
import java.util.UUID
import kotlin.time.Clock
import kotlin.time.Instant

/** A test as the student it was given to has it. */
data class OwnTest(
    val shown: SeeTestToTakeOutput,
    /** Theirs, once they start. */
    val open: OpenTest?,
)

data class OpenTest(
    val workId: String,
    val questions: List<AskedOnTest>,
    /** When it ends, on this phone's own running clock. Null for no clock. */
    val endsAt: Long?,
)

data class AskedOnTest(
    val question: Question,
    val own: Answer?,
    val saidAt: Instant?,
)

/** One answer on its way to the school. */
@Serializable
data class SaidOnTest(
    val workId: String,
    val questionId: String,
    val answer: Answer,
    /** By the server's clock, so what's said last counts whichever arrives last. */
    val at: Instant,
    val durationMs: Long,
    val submissionId: String,
)

/** An open test as this phone has it: everything said here, sent or not, by question, and how long was left. */
@Serializable
private data class TestOnPhone(
    val said: Map<String, SaidOnTest> = emptyMap(),
    val leftMs: Long? = null,
)

/** What the school says each time it hears from a test being taken. */
data class TestBeat(
    val isOver: Boolean,
    val leftMs: Long?,
    val now: Instant,
    /** Only after an answer: what the year's first test asks next. */
    val after: AfterAnswer? = null,
    /** It ended with something said on this phone that never got there. */
    val hasLost: Boolean = false,
) {
    /** [next] is null when that was the last one, and in any other test. */
    data class AfterAnswer(
        val next: Question?,
    )
}

interface OwnTestApi {
    /** Null for one that isn't there, or isn't theirs. */
    suspend fun test(
        session: AuthenticatedSession,
        assignmentId: String,
    ): SeeTestToTakeOutput?

    suspend fun start(
        session: AuthenticatedSession,
        assignmentId: String,
    )

    suspend fun answer(
        session: AuthenticatedSession,
        key: String,
        said: SaidOnTest,
    ): TestBeat

    suspend fun beat(
        session: AuthenticatedSession,
        workId: String,
    ): TestBeat

    suspend fun handIn(
        session: AuthenticatedSession,
        workId: String,
    )
}

class LiveOwnTestApi(
    private val api: SchoolsClients,
    private val maps: BaseMaps,
) : OwnTestApi {
    override suspend fun test(
        session: AuthenticatedSession,
        assignmentId: String,
    ) = api.ask(session) { learning.seeTestToTake(SeeTestToTakeInput(UUID.fromString(assignmentId))) }.data?.let { maps.prepareFor(it) }

    override suspend fun start(
        session: AuthenticatedSession,
        assignmentId: String,
    ) {
        api.ask(session) { learning.startTest(StartTestInput(UUID.fromString(assignmentId)), UUID.randomUUID()) }
    }

    override suspend fun answer(
        session: AuthenticatedSession,
        key: String,
        said: SaidOnTest,
    ): TestBeat {
        val sent =
            AnswerTestInput(
                answer = said.answer.recode<Answer, AnswerTestInputAnswer>(),
                at = said.at,
                durationMs = said.durationMs,
                questionId = UUID.fromString(said.questionId),
                submissionId = UUID.fromString(said.submissionId),
                workId = UUID.fromString(said.workId),
            )
        val heard = api.ask(session) { learning.answerTest(sent, UUID.fromString(key)) }.data
        val next = heard.next?.let { maps.prepareFor(it).asQuestion() }
        return TestBeat(heard.isOver, heard.leftMs?.toLong(), heard.now, TestBeat.AfterAnswer(next))
    }

    override suspend fun beat(
        session: AuthenticatedSession,
        workId: String,
    ): TestBeat {
        val heard = api.ask(session) { learning.beatTest(BeatTestInput(UUID.fromString(workId)), UUID.randomUUID()) }.data
        return TestBeat(heard.isOver, heard.leftMs?.toLong(), heard.now)
    }

    override suspend fun handIn(
        session: AuthenticatedSession,
        workId: String,
    ) {
        api.ask(session) { learning.handInTest(HandInTestInput(UUID.fromString(workId)), UUID.randomUUID()) }
    }
}

/** Saves an answer whenever it gets there. [onHeard] tells the test's own screen what the school said, with the work it's about. */
class TestAnswerKind(
    private val api: OwnTestApi,
    private val onHeard: (workId: String, TestBeat) -> Unit,
) : WaitingKind<SaidOnTest>("testAnswer", SaidOnTest.serializer(), R.string.school_test_not_saved) {
    override suspend fun send(
        session: AuthenticatedSession,
        waiting: Waiting<SaidOnTest>,
    ): Sent<SaidOnTest> {
        val said = waiting.content
        try {
            onHeard(said.workId, api.answer(session, waiting.key, said))
        } catch (e: ApiException) {
            // The year's first test already went on from this question.
            if (e.reason == "otherQuestion") return Sent.Saved
            // Nobody can answer it anymore, such as after the school year closed.
            if (e.asSent() == Sent.Refused) onHeard(said.workId, TestBeat(isOver = true, leftMs = 0, now = said.at))
            throw e
        }
        return Sent.Saved
    }
}

/** The server's clock by this phone's own running one, which nobody can set. */
class ServerClock(
    private val elapsed: () -> Long,
) {
    private var ahead: Long? = null

    /** An answer takes a moment to get here, so whatever puts the clock furthest ahead is the closest. */
    fun hear(now: Instant) {
        val heard = now.toEpochMilliseconds() - elapsed()
        ahead = maxOf(ahead ?: heard, heard)
    }

    /** By the phone's own date until the server was heard once. */
    fun now(): Instant = ahead?.let { Instant.fromEpochMilliseconds(elapsed() + it) } ?: Clock.System.now()

    fun after(milliseconds: Long): Long = elapsed() + milliseconds

    fun until(moment: Long): Long = (moment - elapsed()).coerceAtLeast(0)
}

/**
 * Tests taken on this phone. The server keeps the time and every answer. What's said waits here, sealed, until the school has it,
 * and so does the open test itself: one whose app closed with no signal goes on where it was.
 */
class OwnTestStore(
    private val api: OwnTestApi,
    private val cache: AppCache,
    private val kept: KeptThings,
    private val waiting: WaitingChanges,
    private val kind: TestAnswerKind,
    private val clock: ServerClock,
) {
    private val onPhone = mutableMapOf<String, TestOnPhone>()
    private val writing = Mutex()
    private val beats = MutableSharedFlow<Pair<String, TestBeat>>(extraBufferCapacity = 64)

    private val tests =
        cache.keyed<String, OwnTest>(Audience.SignedIn, setOf(SchoolDomain.OwnWork)) { session, assignmentId ->
            val read = api.test(session!!, assignmentId) ?: notThere()
            clock.hear(read.now)
            keep(session, assignmentId, read)
            read.asOwnTest()
        }

    val heard: Flow<Pair<String, TestBeat>> = beats

    fun test(assignmentId: String): Resource<OwnTest> = tests[assignmentId]

    /** Puts on the screen the open test an earlier run of the app left, until the school answers. */
    suspend fun restore(assignmentId: String) {
        val account = cache.session.current?.accountId ?: return
        val left =
            try {
                kept.read(nameOf(account, assignmentId), SeeTestToTakeOutput.serializer()).firstOrNull()?.value
            } catch (_: IOException) {
                null
            }
        val open = left?.open ?: return
        val leftMs = readOnPhone(account, open.workId.toString()).leftMs ?: open.leftMs?.toLong()
        if (cache.session.current?.accountId != account) return
        tests[assignmentId].offer(left.copy(open = open.copy(leftMs = leftMs?.toDouble())).asOwnTest())
    }

    private suspend fun keep(
        session: AuthenticatedSession,
        assignmentId: String,
        read: SeeTestToTakeOutput,
    ) {
        val name = nameOf(session.accountId, assignmentId)
        try {
            if (read.open == null) kept.forget(name) else kept.keep(name, session.accountId, SeeTestToTakeOutput.serializer(), read)
        } catch (_: IOException) {
            // It stays on the screen while the app is open.
        }
    }

    private suspend fun readOnPhone(
        account: String,
        workId: String,
    ): TestOnPhone =
        onPhone[workId]
            ?: try {
                kept.read(placeOf(account, workId), TestOnPhone.serializer()).firstOrNull()?.value ?: TestOnPhone()
            } catch (_: IOException) {
                TestOnPhone()
            }

    /** In memory at once, and on the disk when its turn comes, as it is by then. */
    private fun note(
        workId: String,
        change: (TestOnPhone) -> TestOnPhone,
    ) {
        val account = cache.session.current?.accountId ?: return
        cache.scope.launch {
            writing.withLock {
                val next = change(readOnPhone(account, workId))
                onPhone[workId] = next
                try {
                    kept.keep(placeOf(account, workId), account, TestOnPhone.serializer(), next)
                } catch (_: IOException) {
                    // It stays in memory while the app is open.
                }
            }
        }
    }

    private fun forgetOnPhone(workId: String) {
        val account = cache.session.current?.accountId ?: return
        cache.scope.launch {
            writing.withLock {
                onPhone -= workId
                try {
                    kept.forget(placeOf(account, workId))
                } catch (_: IOException) {
                    // It goes by itself after two days.
                }
            }
        }
    }

    private fun placeOf(
        account: String,
        workId: String,
    ) = "test-place:$account:$workId"

    private fun nameOf(
        account: String,
        assignmentId: String,
    ) = "test:$account:$assignmentId"

    private fun SeeTestToTakeOutput.asOwnTest() =
        OwnTest(
            shown = this,
            open =
                open?.let { open ->
                    OpenTest(open.workId.toString(), open.questions.map(TestQuestion::asked), open.leftMs?.let { clock.after(it.toLong()) })
                },
        )

    suspend fun start(assignmentId: String): MutationResult<Unit> {
        // Started, or no longer possible: the test read again says which.
        val started = cache.mutate { api.start(it, assignmentId) }
        val isAnswered = started is MutationResult.Done || (started as? MutationResult.Failed)?.code == REFUSED
        if (isAnswered) tests[assignmentId].refresh()
        return if (isAnswered) MutationResult.Done(Unit) else started
    }

    fun now(): Instant = clock.now()

    fun endsAfter(leftMs: Long): Long = clock.after(leftMs)

    /** Keeps an answer on the phone and sends it. */
    fun say(
        session: AuthenticatedSession,
        title: String,
        said: SaidOnTest,
    ) {
        note(said.workId) { it.copy(said = it.said + (said.questionId to said)) }
        waiting.put(kind, session, place = "${said.workId}:${said.questionId}", label = title) { said }
    }

    /** How long is left, by [endsAt], for a phone that opens the test again with no signal. */
    fun keepTime(
        workId: String,
        endsAt: Long,
    ) = note(workId) { it.copy(leftMs = clock.until(endsAt)) }

    /** Everything said on this phone, whether or not the school has it. */
    suspend fun listSaid(workId: String): List<SaidOnTest> {
        val account = cache.session.current?.accountId ?: return emptyList()
        return (readOnPhone(account, workId).said.values + listUnsent(workId)).associateBy { it.questionId }.values.toList()
    }

    /** What was said and the school doesn't have yet. */
    suspend fun listUnsent(workId: String): List<SaidOnTest> = waiting.listOf(kind).map { it.content }.filter { it.workId == workId }

    /** Whether something said is only on this phone because it didn't get through. */
    fun isUnsent(workId: String): Flow<Boolean> = waiting.of(kind).map { list -> list.any { it.content.workId == workId && it.wasTried } }

    /** Whether the school has everything that was said. */
    suspend fun sendAll(workId: String): Boolean {
        waiting.sendAll()
        return listUnsent(workId).isEmpty()
    }

    /** Null when the line is down. */
    suspend fun beat(workId: String): TestBeat? {
        val beat = cache.request(shows = null) { api.beat(it, workId) } as? MutationResult.Done ?: return null
        hear(workId, beat.value)
        return beat.value
    }

    suspend fun handIn(workId: String): MutationResult<Unit> =
        cache.mutate(setOf(SchoolDomain.OwnWork)) { api.handIn(it, workId) }.also { if (it is MutationResult.Done) forgetOnPhone(workId) }

    fun hear(
        workId: String,
        beat: TestBeat,
    ) {
        clock.hear(beat.now)
        val hasLost = beat.isOver && waiting.turnDown(kind) { place -> place.startsWith("$workId:") }
        if (beat.isOver) {
            forgetOnPhone(workId)
            cache.invalidate(setOf(SchoolDomain.OwnWork))
        }
        beats.tryEmit(workId to beat.copy(hasLost = hasLost))
    }

    private companion object {
        const val REFUSED = "REFUSED"
    }
}

private fun TestQuestion.asked() = AskedOnTest(asQuestion(), own?.recode<TestQuestionOwn, Answer>(), saidAt?.let(Instant::parse))
