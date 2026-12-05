package com.zoonk.android.feature.plan

import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.api.models.PlanFinishPrecision
import com.zoonk.api.models.PlanPhase
import kotlinx.datetime.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * Main's `usePhaseEnd`: what each phase's row and the line under the roadmap say about when it ends. It checks the
 * words and dates main writes, word for word, so it reads the English on purpose.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "en")
class PhaseEndTest {
    @get:Rule
    val compose: ComposeContentTestRule = createComposeRule()

    @Test
    fun theLastPhaseShowsItsOwnEndBesideTheFinishRow() {
        val ends = ends(exam(dated = true))

        assertEquals("Jan 2027", ends["Projects"])
        assertEquals("Mar 2027", ends["After the exam"])
    }

    @Test
    fun aLastPhaseWithNoDayOfItsOwnEndsWithThePlan() {
        val page = exam(dated = false)
        val plan =
            page.plan.copy(
                phases =
                    page.plan.phases.map {
                        if (it.name ==
                            "Projects"
                        ) {
                            it.copy(endDate = null, checkpoint = null)
                        } else {
                            it
                        }
                    },
            )

        assertEquals("Feb 2027", ends(page.copy(plan = plan))["Projects"])
    }

    @Test
    fun aPhaseEndsOnItsChallengesDayWhenThatComesAfterItsLastLesson() {
        val plan = learnPlan().withCurrent { it.copy(checkpoint = it.checkpoint?.copy(date = LocalDate(2026, 11, 14))) }

        assertEquals("Sat, Nov 14", ends(page(plan))["Data structures"])
    }

    @Test
    fun theCurrentPhaseIsDatedByItsDayHoweverFar() {
        val plan =
            learnPlan().withCurrent {
                it.copy(endDate = LocalDate(2026, 12, 20), checkpoint = it.checkpoint?.copy(date = LocalDate(2026, 12, 20)))
            }

        assertEquals("Sun, Dec 20", ends(page(plan))["Data structures"])
    }

    @Test
    fun aPhaseWhoseWorkHasNoPlaceInThePlanYetEndsLater() {
        val plan = learnPlan().withPhase("Projects") { it.copy(later = true, startDate = null, endDate = null) }

        assertEquals("Later", ends(page(plan))["Projects"])
    }

    @Test
    fun aFarEndIsSaidByItsYear() {
        val plan = learnPlan().withPhase("Web apps") { it.copy(endDate = LocalDate(2029, 6, 10), precision = PlanFinishPrecision.YEAR) }

        assertEquals("2029", ends(page(plan))["Web apps"])
    }

    private fun ends(page: PlanPageState): Map<String, String?> {
        val ends = mutableMapOf<String, String?>()
        compose.setContent { page.plan.phases.forEach { ends[it.name] = phaseEnd(page, it)?.text } }
        compose.waitForIdle()
        return ends
    }

    private fun com.zoonk.api.models.Plan.withCurrent(change: (PlanPhase) -> PlanPhase) =
        copy(phases = phases.map { if (it.state == PlanPhase.State.CURRENT) change(it) else it })

    private fun com.zoonk.api.models.Plan.withPhase(
        name: String,
        change: (PlanPhase) -> PlanPhase,
    ) = copy(phases = phases.map { if (it.name == name) change(it) else it })

    private fun page(plan: com.zoonk.api.models.Plan): PlanPageState {
        val summary = learnerSummary()
        return PlanPageState(summary.goals.first(), plan, summary)
    }

    /** Four phases to the exam on Jan 31, 2027, then After the exam; the plan's estimate ends Feb 6. */
    private fun exam(dated: Boolean): PlanPageState {
        val summary = learnerSummary(kind = "exam", title = "ENEM")
        val base = learnPlan()
        val after =
            base.phases.last().copy(
                index = 4,
                name = "After the exam",
                kind = PlanPhase.Kind.AFTER_EXAM,
                startDate = LocalDate(2027, 2, 1),
                endDate = LocalDate(2027, 3, 15),
            )
        val plan =
            base.copy(
                phases = base.phases + after,
                schedule = base.schedule.copy(targetDate = base.schedule.targetDate.takeIf { dated }, fullCourse = true),
                estimate = base.estimate.copy(endDate = LocalDate(2027, 2, 6)),
            )
        return PlanPageState(summary.goals.first(), plan, summary)
    }
}
