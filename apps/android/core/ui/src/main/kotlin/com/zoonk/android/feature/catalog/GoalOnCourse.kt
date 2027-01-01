package com.zoonk.android.feature.catalog

import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.LearnerSummaryGoal

/** The goals a start on the course opens: one, or one for each of an exam's jobs the learner takes. */
fun LearnerSummary.goalsOnCourse(courseId: String): List<LearnerSummaryGoal> =
    goals.filter { goal ->
        (goal.startCourseIds?.any { it.toString() == courseId } ?: (goal.courseId?.toString() == courseId)) &&
            goal.status == LearnerSummaryGoal.Status.ACTIVE &&
            goal.kind != LearnerSummaryGoal.Kind.EXPLAIN
    }

/** A start that names an exam's [job] opens the goal for that one, or the one still asking which. */
fun LearnerSummary.goalOnCourse(
    courseId: String,
    job: String? = null,
): LearnerSummaryGoal? =
    goalsOnCourse(courseId).let { goals ->
        goals.firstOrNull { job == null || it.examJob == job } ?: goals.firstOrNull { it.examJob == null }
    }
