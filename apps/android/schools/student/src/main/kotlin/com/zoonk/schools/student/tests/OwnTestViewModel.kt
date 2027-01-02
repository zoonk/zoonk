package com.zoonk.schools.student.tests

import android.os.SystemClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionClock
import com.zoonk.schools.data.OpenTest
import com.zoonk.schools.data.OwnTest
import com.zoonk.schools.data.OwnTestStore
import com.zoonk.schools.data.SaidOnTest
import com.zoonk.schools.data.TestBeat
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

/** What a screen shows of a test being taken. */
internal data class RunningTest(
    val workId: String,
    val title: String,
    /** The year's first: each question follows from the last answer, so there's no going back. */
    val isFirst: Boolean,
    val isLarge: Boolean,
    /** How many it asks in all. */
    val total: Int,
    /** The year's first has only the one it asks now. */
    val questions: List<Question>,
    val answers: Map<String, Answer>,
    /** Past the last one is the last look. */
    val index: Int,
    /** How many the year's first asked before this one. */
    val asked: Int = 0,
    /** On this phone's own running clock. Null for no clock. */
    val endsAt: Long? = null,
) {
    val question: Question? get() = if (isFirst) questions.firstOrNull() else questions.getOrNull(index)

    /** Of each question, in order. */
    val answered: List<Boolean> get() = questions.map { it.itemId in answers }
}

/**
 * A test being taken. The server keeps the time and every answer: this says it's still there, hears how much is left and shows
 * what's said at once. An answer waits for the line and never for the screen.
 */
internal class OwnTestViewModel(
    private val assignmentId: String,
    private val store: OwnTestStore,
    private val sessions: SessionSource,
    elapsed: () -> Long = SystemClock::elapsedRealtime,
) : ViewModel() {
    val visit = Visit()
    val test = store.test(assignmentId)
    val time = QuestionClock(elapsed)

    /** Something the student asked for didn't get through. */
    val failed = visit.outcome<Unit>()

    var run by mutableStateOf<RunningTest?>(null)
        private set
    var isOver by mutableStateOf(false)
        private set

    /** It ended with something they said that never got there, so it isn't all handed in. */
    var hasLost by mutableStateOf(false)
        private set

    /** Handing in, or waiting for the year's first test to say what it asks next. */
    var isMoving by mutableStateOf(false)
        private set
    var isUnsent by mutableStateOf(false)
        private set

    /** Said and not on its way yet: half a number isn't an answer, and the year's first sends one with Next. */
    private var held: SaidOnTest? = null
    private var typing: Job? = null
    private var following: Job? = null

    init {
        viewModelScope.launch { store.restore(assignmentId) }
        viewModelScope.launch { store.heard.collect { (workId, beat) -> if (workId == run?.workId) hear(beat) } }
    }

    /** Each read of the test. The run stays this screen's own: a later read only says what changed about it. */
    fun take(read: OwnTest) {
        val open = read.open
        val now = run
        when {
            open == null -> if (now != null) isOver = true
            now?.workId != open.workId -> viewModelScope.launch { begin(read, open) }
            now.isFirst && held == null && !isMoving -> run = now.copy(questions = open.questions.map { it.question }, endsAt = open.endsAt)
            else -> run = now.copy(endsAt = open.endsAt)
        }
    }

    private suspend fun begin(
        read: OwnTest,
        open: OpenTest,
    ) {
        // What was said here, sent or not, unless something newer was said elsewhere since.
        val here =
            store.listSaid(open.workId).filter { said ->
                val saidAt = open.questions.firstOrNull { it.question.itemId == said.questionId }?.saidAt
                saidAt == null || said.at > saidAt
            }
        if (run?.workId == open.workId) return
        val said = open.questions.associate { it.question.itemId to it.own } + here.associate { it.questionId to it.answer }
        val answers = said.mapNotNull { (id, answer) -> answer?.let { id to it } }.toMap()
        val blank = open.questions.indexOfFirst { it.question.itemId !in answers }
        isOver = false
        run =
            RunningTest(
                workId = open.workId,
                title = read.shown.title,
                isFirst = read.shown.isFirst,
                isLarge = read.shown.isLarge,
                total = read.shown.questions.toInt(),
                questions = open.questions.map { it.question },
                answers = answers,
                index = if (blank == -1) open.questions.size else blank,
                endsAt = open.endsAt,
            )
        time.restart()
        following?.cancel()
        following = viewModelScope.launch { store.isUnsent(open.workId).collect { isUnsent = it } }
    }

    private fun hear(beat: TestBeat) {
        val now = run ?: return
        if (beat.isOver) {
            hasLost = hasLost || beat.hasLost
            isOver = true
            return
        }
        val timed = now.copy(endsAt = beat.leftMs?.let(store::endsAfter))
        val after = beat.after?.takeIf { now.isFirst }
        run = if (after == null) timed else timed.copy(questions = listOfNotNull(after.next), asked = now.asked + 1)
        if (after != null) time.restart()
    }

    fun start() {
        if (isMoving) return
        val asked = visit.number
        isMoving = true
        viewModelScope.launch {
            if (store.start(assignmentId) is MutationResult.Failed) failed.send(asked, Unit)
            isMoving = false
        }
    }

    /**
     * A pick is sent at once. What's typed waits for a pause, or for the next question. What's cleared is taken back,
     * unless nothing was there.
     */
    fun say(
        question: Question,
        answer: Answer?,
        isTyped: Boolean,
    ) {
        val now = run ?: return
        if (answer == null && question.itemId !in now.answers) return
        if (held?.questionId != question.itemId) flush()
        run = now.copy(answers = if (answer == null) now.answers - question.itemId else now.answers + (question.itemId to answer))
        held =
            SaidOnTest(
                workId = now.workId,
                questionId = question.itemId,
                answer = answer,
                at = store.now(),
                durationMs = time.durationMs(),
                submissionId = UUID.randomUUID().toString(),
            ).takeUnless { answer == null && now.isFirst }
        typing?.cancel()
        when {
            now.isFirst -> {}

            isTyped -> {
                typing =
                    viewModelScope.launch {
                        delay(TYPING)
                        flush()
                    }
            }

            else -> {
                flush()
            }
        }
    }

    /** Keeps what's said on the phone, on its way to the school. */
    private fun flush() {
        typing?.cancel()
        val said = held ?: return
        val session = sessions.current ?: return
        held = null
        store.say(session, run?.title.orEmpty(), said)
    }

    /** The app is leaving the screen, and what's typed would leave with it. */
    fun pause() {
        if (run?.isFirst == false) flush()
        keepTime()
    }

    fun open(index: Int) {
        flush()
        time.restart()
        run = run?.copy(index = index)
    }

    fun goOn() {
        val now = run ?: return
        if (!now.isFirst) return open(now.index + 1)
        if (isMoving || now.question?.itemId !in now.answers) return
        isMoving = true
        viewModelScope.launch {
            flush()
            // The school picks the next question from this answer, so this one waits for the line.
            store.sendAll(now.workId)
            isMoving = false
        }
    }

    fun handIn() = end(saysFailure = true)

    /** The school gives back time nobody was here for, so it's asked first. It ends it by itself for someone whose line is down. */
    fun timeUp() {
        val now = run ?: return
        if (isMoving || isOver) return
        viewModelScope.launch {
            flush()
            store.sendAll(now.workId)
            if (store.beat(now.workId)?.leftMs == 0L) end(saysFailure = false)
        }
    }

    private fun end(saysFailure: Boolean) {
        val now = run ?: return
        if (isMoving || isOver) return
        val asked = visit.number
        isMoving = true
        viewModelScope.launch {
            flush()
            val isIn = store.sendAll(now.workId) && (isOver || store.handIn(now.workId) is MutationResult.Done)
            if (isIn) {
                isOver = true
            } else if (saysFailure) {
                failed.send(asked, Unit)
            }
            isMoving = false
        }
    }

    suspend fun beat() {
        val now = run?.takeUnless { isOver } ?: return
        store.beat(now.workId)
        keepTime()
    }

    private fun keepTime() {
        val now = run?.takeUnless { isOver } ?: return
        now.endsAt?.let { store.keepTime(now.workId, it) }
    }

    override fun onCleared() = pause()

    private companion object {
        /** Long enough that a number half typed isn't an answer. */
        val TYPING = 1.2.seconds
    }
}
