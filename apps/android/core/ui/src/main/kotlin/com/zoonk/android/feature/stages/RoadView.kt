package com.zoonk.android.feature.stages

import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.StageCloser
import com.zoonk.api.models.StageState

fun com.zoonk.api.models.Road.toRoad(
    goal: String,
    days: String? = null,
): Road {
    val marks =
        buildList {
            for (stage in stages) {
                val route = if (stage.id == current?.id) AppRoute.Learn else AppRoute.Stage(stage.id)
                add(RoadMark(stage.number, stage.title, done = stage.state == StageState.DONE, route = route, known = stage.known == true))
                val closer = stage.closer ?: continue
                val kind =
                    when (closer.kind) {
                        StageCloser.Kind.CALL -> RoadCloser.Call
                        StageCloser.Kind.TRICKSTER -> RoadCloser.Trickster
                        StageCloser.Kind.UNKNOWN_DEFAULT_OPEN_API -> continue
                    }
                val done = closer.state == StageCloser.State.DONE
                add(RoadMark(stage.number, stage.title, kind, done, closer.fight()))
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

private fun StageCloser.fight(): AppRoute.Challenge? =
    planItemId?.takeIf { kind == StageCloser.Kind.TRICKSTER }?.let { AppRoute.Challenge(it.toString()) }

fun StageCloser.inStages(): AppRoute? = if (kind == StageCloser.Kind.CALL && state == StageCloser.State.CURRENT) AppRoute.Learn else fight()
