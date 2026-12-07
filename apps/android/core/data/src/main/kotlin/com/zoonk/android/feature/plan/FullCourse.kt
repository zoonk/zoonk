package com.zoonk.android.feature.plan

import androidx.compose.runtime.Immutable
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanFinishPrecision
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate

/**
 * Main's `useFullCourse`: studying everything, an exam's past its date and another goal's without
 * one. [endDate] only for an exam, whose plan already knows it. A dated goal's plan practices until
 * its date, so its end without one is previewed when asked.
 */
@Immutable
data class FullCourse(
    val isExam: Boolean,
    val on: Boolean,
    val endDate: LocalDate?,
    val precision: PlanFinishPrecision?,
) {
    fun operations(on: Boolean): List<PlanOp> = if (isExam) listOf(PlanOp.FullCourse(on)) else listOf(PlanOp.TargetDate(null))
}

/** Null when there's nothing to choose. */
fun fullCourse(page: PlanPageState): FullCourse? = fullCourse(page.plan, page.goal.kind)

fun fullCourse(
    plan: Plan,
    kind: LearnerSummaryGoal.Kind,
): FullCourse? {
    val exam = kind == LearnerSummaryGoal.Kind.EXAM
    val schedule = plan.schedule
    schedule.targetDate ?: return null
    val fits = plan.feasibility?.fits ?: false
    if (kind == LearnerSummaryGoal.Kind.EXPLAIN || (exam && fits && !schedule.fullCourse)) return null
    val end = if (exam) plan.estimate.fullCourseEndDate else null
    return FullCourse(exam, schedule.fullCourse, end?.toJavaLocalDate(), plan.estimate.precision)
}
