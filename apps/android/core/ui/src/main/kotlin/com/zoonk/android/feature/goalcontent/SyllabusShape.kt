package com.zoonk.android.feature.goalcontent

import com.zoonk.api.models.GoalProgressGoal
import com.zoonk.api.models.PathSyllabus

/** An exam's plan lists subjects; any other plan lists modules, and its pages call each one a module. */
val PathSyllabus.isExam: Boolean
    get() = goal.kind == GoalProgressGoal.Kind.EXAM

/** Language units and single-course paths keep the plan's path; exams and multi-module plans have subject pages. */
val PathSyllabus.hasSubjectPages: Boolean
    get() = goal.kind != GoalProgressGoal.Kind.LANGUAGE && (kind == PathSyllabus.Kind.NOTICE || subjects.size > 1)

/** "Asked a lot" on every row tells nothing, so it only marks rows when it sets some apart: [asked] says which are. */
fun setsApart(asked: List<Boolean>): Boolean {
    val frequent = asked.count { it }
    return frequent > 0 && frequent < asked.size
}
