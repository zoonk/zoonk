package com.zoonk.schools.student.practice

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.android.feature.practice.AnswerSender
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerFeedback
import com.zoonk.android.feature.questions.AnsweredMark
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.FinishLessonOutputFinished
import com.zoonk.schools.api.models.TestQuestion
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.Practice
import com.zoonk.schools.data.PracticeAnswer
import com.zoonk.schools.data.PracticeApi
import com.zoonk.schools.data.PracticeStore
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.asQuestion
import com.zoonk.schools.data.who
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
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

private val QUESTIONS = listOf("00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002")

/** A practice somebody left after its first question. */
private class FakePractice : PracticeApi {
    val answered = mutableListOf<Pair<String, String>>()

    override suspend fun practice(
        session: AuthenticatedSession,
        assignmentId: String,
    ): Practice {
        val questions =
            QUESTIONS.map { id ->
                ApiJson
                    .decodeFromString<TestQuestion>(
                        """{"context":null,"image":null,"visual":null,"citation":null,"entry":null,"format":"multipleChoice","heard":null,"key":null,
                        "left":null,"options":["Earth","Mars"],"points":1,"question":"Which is red?","questionId":"$id","right":null,
                        "select":null,"set":null,"skillId":null,"unit":null,"own":null,"saidAt":null}""",
                    ).asQuestion()
            }
        return Practice("Planets", listOf(questions[0].copy(answered = AnsweredMark(false)), questions[1]), workId = "first")
    }

    override suspend fun start(
        session: AuthenticatedSession,
        assignmentId: String,
    ) = "second"

    override suspend fun answer(
        session: AuthenticatedSession,
        given: PracticeAnswer,
    ): AnswerFeedback {
        answered += given.workId to given.questionId
        return AnswerFeedback(isCorrect = true)
    }

    override suspend fun finish(
        session: AuthenticatedSession,
        workId: String,
    ) = FinishLessonOutputFinished(right = 1, waiting = 0, wrong = 1)
}

@OptIn(ExperimentalCoroutinesApi::class)
class PracticeViewModelTest {
    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    @Test
    fun `trying again asks every question once more, in a try of its own`() =
        runTest(UnconfinedTestDispatcher()) {
            val api = FakePractice()
            val people = FakeSessionApi(mutableMapOf("ada" to who("student", "Ada", "a")))
            val sessions = SchoolSessions(people, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }
            sessions.open(NewSession("ada", SessionKind.School))
            val model = PracticeViewModel("practice", PracticeStore(api, AppCache(sessions, backgroundScope)), now = { 0 })
            val practice = api.practice(checkNotNull(sessions.current), "practice")

            fun answerNext() {
                val run = checkNotNull(model.run)
                model.submit(practice.questions[run.index], Answer.Choice(1), AnswerSender.Check)
                model.next(practice.questions)
            }

            model.begin(practice)
            answerNext()
            assertNotNull(model.finished)

            model.again()
            assertNull(model.finished)
            repeat(QUESTIONS.size) { answerNext() }
            assertNotNull(model.finished)
            assertEquals(listOf("first" to QUESTIONS[1], "second" to QUESTIONS[0], "second" to QUESTIONS[1]), api.answered)
        }
}
