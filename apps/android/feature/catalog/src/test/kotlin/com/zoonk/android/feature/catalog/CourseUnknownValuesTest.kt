package com.zoonk.android.feature.catalog

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.summary
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.components.Subject
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.api.models.CourseChapter
import com.zoonk.api.models.CourseResource
import com.zoonk.api.models.CourseResult
import com.zoonk.api.models.ExamPay
import com.zoonk.api.models.LearnerSummaryGoal
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class CourseUnknownValuesTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun aCourseInANewCategoryHasNoSubjectsColorOrName() {
        assertEquals(Subject.General, Subject.of(unknownValue<CourseResult>("CourseResult.subject").subject?.value))
        val course = unknownValue<CourseResource>("CourseResource.categories")
        assertEquals(Subject.General, Subject.of(course.categories.first().value))
    }

    @Test
    fun aGoalAtANewLevelOpensTheCourseAtItsFirstOne() {
        val goal = unknownValue<LearnerSummaryGoal>("LearnerSummaryGoal.courseLevel").copy(courseId = COURSE)
        val chapter = knownValue<CourseChapter>("CourseChapter.level")
        val summary = LoadState.Loaded(summary(readAt = 0, nextChangeAt = 0).copy(goals = listOf(goal)))

        assertEquals(chapter.level, outlineLevel(listOf(chapter), COURSE.toString(), hasSession = true, summary))
    }

    @Test
    fun aPayForANewPeriodIsLeftOut() {
        val shown = ShownWords(compose)

        fun saysNothing(pay: ExamPay) =
            shown.isEmpty {
                ExamFacts(ExamFactWords(job = null, pay = examPay(pay.copy(currency = "BRL")), day = null, board = null, year = null))
            }

        assertTrue(saysNothing(unknownValue("ExamPay.per")))
        assertFalse(saysNothing(knownValue("ExamPay.per")))
    }

    private companion object {
        val COURSE: java.util.UUID = java.util.UUID(0, 9)
    }
}
