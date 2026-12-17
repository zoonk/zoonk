package com.zoonk.android.feature.plan

import androidx.compose.runtime.Immutable
import com.zoonk.api.models.PathStage
import com.zoonk.api.models.PathStageEnd
import com.zoonk.api.models.PlanPathStage
import com.zoonk.api.models.StudyStoryStage

/** A numbered stage of the plan as Today, a finished lesson and the Plan draw it: its number, its lessons and what ends it. */
@Immutable
data class PathStageView(
    val number: Long,
    val lessonsDone: Int,
    val lessonsTotal: Int,
    /** Null when a test found all of it known. */
    val end: PathStageEnd?,
) {
    /** Lessons left before what ends it. */
    val lessonsLeft: Int get() = (lessonsTotal - lessonsDone).coerceAtLeast(0)
}

fun PathStage.toView() = PathStageView(number, lessonsDone.toInt(), lessonsTotal.toInt(), end)

fun StudyStoryStage.toView() = PathStageView(number, lessonsDone.toInt(), lessonsTotal.toInt(), end)

fun PlanPathStage.toView() = PathStageView(number, lessonsDone.toInt(), lessonsTotal.toInt(), end)
