package com.zoonk.android.feature.activities.sorting

import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.player.model.ActivityAnswer

/** The answer once every item has a group, in the items' order. */
internal fun placementsAnswer(
    ids: List<String>,
    placements: Map<String, String>,
): ActivityAnswer? = if (ids.all { it in placements }) assignmentAnswer(ids.associateWith { placements.getValue(it) }) else null
