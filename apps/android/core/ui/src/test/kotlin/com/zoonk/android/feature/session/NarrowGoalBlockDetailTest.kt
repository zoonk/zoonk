package com.zoonk.android.feature.session

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyDay
import com.zoonk.api.models.UnstartedStudyDay
import kotlinx.serialization.json.JsonArray
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** Up next says what a narrow goal's lesson settles in the learner's question in place of what it teaches. */
@RunWith(AndroidJUnit4::class)
class NarrowGoalBlockDetailTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val lesson =
        arrayOf(
            "kind" to "learn",
            "screen" to "lesson",
            "canDo" to CAN_DO,
            "goalConnection" to CONNECTION,
        )

    @Test
    fun aNarrowGoalsLessonSaysWhatItSettlesOnAnOpenedAndAnUnopenedDay() {
        val opened = decodeFixture<StudyBlock>("study-block", *lesson).toDayStep()
        val unopened =
            StudyDay
                .UnstartedStudyDayValue(
                    decodeFixture<UnstartedStudyDay>(
                        "unstarted-study-day",
                        "blocks" to JsonArray(listOf(fixture("unstarted-study-day-blocks-inner", *lesson))),
                    ),
                ).toDayView()
                .steps
                .single()

        assertEquals(listOf(CONNECTION, CONNECTION), detailsOf(opened, unopened))
    }

    @Test
    fun anyOtherLessonSaysWhatItTeaches() {
        val step = decodeFixture<StudyBlock>("study-block", *lesson, "goalConnection" to null).toDayStep()

        assertEquals(listOf(CAN_DO), detailsOf(step))
    }

    @Test
    fun aRematchLessonAndALessonBackAgainKeepTheirOwnLines() {
        val rematch = decodeFixture<StudyBlock>("study-block", *lesson, "reinforcement" to true).toDayStep()
        val again = decodeFixture<StudyBlock>("study-block", *lesson, "returning" to "again").toDayStep()

        assertEquals(
            listOf(appString(R.string.session_block_rematch_lesson), appString(R.string.session_block_returning_again)),
            detailsOf(rematch, again),
        )
    }

    private fun detailsOf(vararg steps: DayStep): List<String?> {
        var details: List<String?> = emptyList()
        rule.setContent { details = steps.map { blockDetail(it) } }
        rule.waitForIdle()
        return details
    }

    private companion object {
        const val CAN_DO = "Read a ferritin result"
        const val CONNECTION = "Ferritin is how you tell iron deficiency apart in heart failure, where inflammation raises it."
    }
}
