package com.zoonk.android.feature.plan

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.PlanPhase
import kotlinx.datetime.LocalDate
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "en-rUS")
class ExamPathTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun aMockOnlyPhaseHasNoLessonsAction() {
        val summary = learnerSummary(kind = "exam", title = "ENEM")
        val plan = learnPlan()
        val current = plan.phases.first { it.state == PlanPhase.State.CURRENT }
        val phase =
            current.copy(
                name = "Practice",
                lessonsTotal = 0,
                lessonsDone = 0,
                chapters = emptyList(),
                checkpoint = null,
                mocks = current.mocks.copy(count = 1, nextDate = LocalDate(2026, 10, 28)),
            )
        val page = PlanPageState(summary.goals.first(), plan.copy(phases = listOf(phase)), summary)

        compose.setContent {
            ZoonkTheme { ExamPath(page, PlanLinks(rememberAppNavigator(), page)) }
        }

        compose.onNodeWithText(appString(R.string.plan_mock_exam)).assertExists()
        compose.onNodeWithText(appString(R.string.plan_lessons)).assertDoesNotExist()
    }
}
