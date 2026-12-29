package com.zoonk.android.feature.stages

import com.zoonk.api.models.StageCloser
import com.zoonk.api.models.StageState

fun com.zoonk.api.models.Road.toRoad(
    goal: String,
    days: String? = null,
): Road {
    val marks =
        buildList {
            for (stage in stages) {
                add(RoadMark(stage.number, stage.title, done = stage.state == StageState.DONE))
                stage.closer?.let {
                    val kind =
                        when (it.kind) {
                            StageCloser.Kind.CALL -> RoadCloser.Call
                            StageCloser.Kind.TRICKSTER -> RoadCloser.Trickster
                            StageCloser.Kind.UNKNOWN_DEFAULT_OPEN_API -> null
                        }
                    if (kind != null) add(RoadMark(stage.number, stage.title, kind, done = it.state == StageCloser.State.DONE))
                }
            }
        }
    val here = stages.firstOrNull { it.id == current?.id }
    val index =
        when {
            current == null -> {
                marks.size
            }

            here == null -> {
                if (requireNotNull(current).number < stages.first().number) -1 else marks.size + 1
            }

            else -> {
                marks.indexOfFirst { it.stage == here.number } +
                    if (here.state == StageState.DONE && here.closer?.state == StageCloser.State.CURRENT) 1 else 0
            }
        }
    return Road(marks, index, goal, stages.last().number == total, days)
}
