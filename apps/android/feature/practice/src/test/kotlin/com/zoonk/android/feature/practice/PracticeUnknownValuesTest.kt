package com.zoonk.android.feature.practice

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.recode
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.completedlessons.title
import com.zoonk.android.feature.mistakes.toQuestions
import com.zoonk.android.feature.practice.block.toQuestions
import com.zoonk.android.feature.questions.Question
import com.zoonk.api.models.Checkpoint
import com.zoonk.api.models.CheckpointQuestionsInner
import com.zoonk.api.models.CompletedLessonFilter
import com.zoonk.api.models.MistakePractice
import com.zoonk.api.models.StudyBlockDetail
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PracticeUnknownValuesTest {
    @Test
    fun practiceAsksTheSameWhateverTheLessonsLevelAndTheMistakesCause() {
        assertEquals(
            knownValue<MistakePractice>("MistakePractice.practice.lesson.level").toQuestions(),
            unknownValue<MistakePractice>("MistakePractice.practice.lesson.level").toQuestions(),
        )
        assertEquals(
            knownValue<MistakePractice>("MistakePractice.practice.cause").toQuestions(),
            unknownValue<MistakePractice>("MistakePractice.practice.cause").toQuestions(),
        )
        assertEquals(
            knownValue<StudyBlockDetail>("StudyBlockDetail.questions.screen.level").toQuestions().screens,
            unknownValue<StudyBlockDetail>("StudyBlockDetail.questions.screen.level").toQuestions().screens,
        )
        assertEquals(asked(knownValue("Checkpoint.questions.screen.level")), asked(unknownValue("Checkpoint.questions.screen.level")))
    }

    @Test
    fun aListGroupedInANewWayHasNoNameForItsGroups() {
        assertNull(unknownValue<CompletedLessonFilter>("CompletedLessonFilter.kind").kind.title)
    }

    private fun asked(checkpoint: Checkpoint) = checkpoint.questions.map { it.recode<CheckpointQuestionsInner, Question>() }
}
