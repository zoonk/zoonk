package com.zoonk.android.feature.session

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockCapsulesInner
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class ReviewStartsTest {
    @Test
    fun onlyReviewsWithCapsulesCountTowardThreeStartsForEachGoal() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val starts = ReviewStarts(context)
        val otherGoal = UUID.randomUUID()

        assertTrue(starts.isEarly(GOAL))
        repeat(2) {
            starts.note(capsuleReview, GOAL)
            assertTrue(starts.isEarly(GOAL))
        }
        starts.note(reviewWarmUp, GOAL)
        starts.note(step(1), GOAL)
        assertTrue(starts.isEarly(GOAL))

        starts.note(capsuleReview, GOAL)
        val reopened = ReviewStarts(context)
        assertFalse(reopened.isEarly(GOAL))
        assertTrue(reopened.isEarly(otherGoal))
    }
}

internal val reviewWarmUp =
    step(0, kind = StudyBlock.Kind.REVIEW, screen = StudyBlock.Screen.SESSION, lessonId = null).copy(questions = 1)

internal val capsuleReview =
    reviewWarmUp.copy(
        capsules =
            listOf(
                StudyBlockCapsulesInner(
                    format = StudyBlockCapsulesInner.Format.RAPID_FIRE,
                    key = "percentages",
                    lessonId = null,
                    opened = false,
                    questions = 1,
                    title = "Percentages",
                ),
            ),
    )
