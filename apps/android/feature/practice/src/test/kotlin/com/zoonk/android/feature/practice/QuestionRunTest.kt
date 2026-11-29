package com.zoonk.android.feature.practice

import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerFeedback
import com.zoonk.android.feature.questions.AnsweredMark
import com.zoonk.android.feature.questions.Drill
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.ui.components.TaskSegment
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class QuestionRunTest {
    private fun question(
        id: String,
        answered: AnsweredMark? = null,
        drill: Drill? = null,
        mistakeId: String? = null,
        placement: Boolean = false,
    ) = Question(
        id,
        QuestionFormat.MultipleChoice,
        "Q$id",
        options = listOf("a", "b"),
        answered = answered,
        drill = drill,
        mistakeId = mistakeId,
        placement = placement,
    )

    @Test
    fun resumesAtTheFirstUnansweredQuestionAndWaitsForFinishWhenAllAreAnswered() {
        val questions = listOf(question("1", AnsweredMark(true)), question("2"), question("3"))
        assertEquals(1, QuestionRun.begin(questions).index)
        assertEquals(RunPhase.Answering, QuestionRun.begin(questions).phase)

        val answered = questions.map { it.copy(answered = AnsweredMark(false)) }
        assertEquals(RunPhase.FinishReady, QuestionRun.begin(answered).phase)
    }

    @Test
    fun aMistakesIdeasComeFirstOnlyOnItsFirstQuestion() {
        val reteach = Drill(Drill.Kind.Reteach, Drill.Lesson("l", "Cells", listOf("ATP")))
        val questions = listOf(question("1", drill = reteach, mistakeId = "m"), question("2", drill = reteach, mistakeId = "m"))

        val run = QuestionRun.begin(questions)
        assertEquals(DrillStage.Ideas, run.stage)
        assertEquals(DrillStage.Open, run.start().stage)

        val second = run.start().answered(Answer.Choice(0), AnswerFeedback(isCorrect = true)).next(questions)
        assertEquals(DrillStage.Open, second.stage)
    }

    @Test
    fun aMistakesIdeasAskTheBuddyAboutTheirLessonThenTheQuestionAsksAboutItself() {
        val reteach = Drill(Drill.Kind.Reteach, Drill.Lesson("l", "Cells", listOf("ATP")))
        val gap = question("1", drill = reteach, mistakeId = "m")
        val run = QuestionRun.begin(listOf(gap))

        assertEquals(TutorScope.Lesson("l", stepIds = emptyList()), runTutorScope(gap, run, blockId = null))
        assertEquals(
            TutorScope.Item("1", blockId = null, answered = false, mistakeId = "m"),
            runTutorScope(gap, run.start(), blockId = null),
        )
    }

    @Test
    fun aMistakesIdeasKeepTheLessonsBuddyWhenItsQuestionHasNone() {
        val reteach = Drill(Drill.Kind.Reteach, Drill.Lesson("l", "Cells", listOf("ATP")))
        val gap = question("1", drill = reteach, mistakeId = "m").copy(tutorAvailable = false)
        val run = QuestionRun.begin(listOf(gap))

        assertEquals(TutorScope.Lesson("l"), runTutorScope(gap, run, blockId = null))
        assertNull(runTutorScope(gap, run.start(), blockId = null))
    }

    @Test
    fun aReadCarefullyDrillOpensEveryQuestionWithItsAnswers() {
        val misread = Drill(Drill.Kind.ReadCarefully)
        val questions = listOf(question("1", drill = misread, mistakeId = "m"), question("2", drill = misread, mistakeId = "m"))
        val run = QuestionRun.begin(questions)
        assertEquals(DrillStage.Open, run.stage)
        assertEquals(true, run.canAnswer)

        val second = run.answered(Answer.Choice(0), AnswerFeedback(isCorrect = true)).next(questions)
        assertEquals(DrillStage.Open, second.stage)
        assertEquals(true, second.canAnswer)
    }

    @Test
    fun movingPastTheLastQuestionFinishes() {
        val questions = listOf(question("1"))
        val run = QuestionRun.begin(questions).answered(Answer.Choice(1), AnswerFeedback(isCorrect = false)).next(questions)
        assertEquals(RunPhase.Finishing, run.phase)
    }

    @Test
    fun segmentsReadAPlacementOrABlankAsNeitherRightNorWrong() {
        val questions = listOf(question("1"), question("2", placement = true), question("3"), question("4"), question("5"))
        val run =
            QuestionRun
                .begin(questions)
                .answered(Answer.Choice(0), AnswerFeedback(isCorrect = true))
                .next(questions)
                .answered(Answer.DontKnow, AnswerFeedback(isCorrect = false))
                .next(questions)
                .answered(Answer.DontKnow, AnswerFeedback(isCorrect = false, blank = true))
                .next(questions)

        assertEquals(
            listOf(TaskSegment.Right, TaskSegment.Read, TaskSegment.Read, TaskSegment.Current, TaskSegment.Ahead),
            segments(questions, run),
        )
    }

    @Test
    fun theNetTallyCountsThisVisitAndAnEarlierOnesBlanksAsNeither() {
        val questions =
            listOf(question("1", AnsweredMark(false, blank = true)), question("2", AnsweredMark(true)), question("3"), question("4"))
        val run =
            QuestionRun
                .begin(questions)
                .answered(Answer.TrueFalse(true), AnswerFeedback(isCorrect = false))

        assertEquals(NetTally(right = 1, wrong = 1), netTally(questions, run))
    }
}
