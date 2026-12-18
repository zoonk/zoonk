package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.models.LessonOrder
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive

@Serializable
data class PlayOrder(
    val goal: LessonOrder = LessonOrder.TRY_FIRST,
    val current: LessonOrder = goal,
    val linked: Boolean = false,
    val noticeOwed: Boolean = false,
    val early: LessonOrder? = null,
    val late: Boolean = false,
    val forced: Boolean = false,
) {
    val other get() = if (current == LessonOrder.EXPLAIN_FIRST) LessonOrder.TRY_FIRST else LessonOrder.EXPLAIN_FIRST
    val overrideValue: JsonElement? get() =
        when {
            !linked || forced -> null
            !late && early == current && current != goal -> JsonPrimitive(current.value)
            else -> JsonNull
        }
}

internal class LinkedScreens(
    private val ids: List<String>,
    steps: Map<String, LessonStep>,
) {
    private val groups =
        buildMap<String, MutableList<String>> {
            val byPosition = ids.asReversed().associateBy { steps[it]?.position }
            for (id in ids.distinct()) {
                val position =
                    when (val content = steps[id]?.content) {
                        is StepContent.Explanation -> content.content.explains
                        is StepContent.WorkedExample -> content.content.explains
                        else -> null
                    } ?: continue
                val decision = byPosition[position.toInt()] ?: continue
                if (decision != id) getOrPut(decision) { mutableListOf() }.add(id)
            }
        }
    private val explanations = groups.values.flatten().toSet()
    val first = ids.firstOrNull { it in groups || it in explanations }

    fun arrange(order: LessonOrder): List<String> {
        val placed = mutableSetOf<String>()
        return buildList {
            for (id in ids) {
                if (id in explanations) continue
                val group = groups[id].orEmpty().takeIf { placed.add(id) }.orEmpty()
                if (order == LessonOrder.EXPLAIN_FIRST) addAll(group)
                add(id)
                if (order != LessonOrder.EXPLAIN_FIRST) addAll(group)
            }
        }
    }
}

private val LessonPlayerState.switchStart get() =
    if (phase == LessonPhase.Playing && !(currentStep?.decision != null && queue[position] in revealed)) position else position + 1

private fun LessonPlayerState.switched(): List<String>? {
    if (!order.linked || quickCheck != null || phase !in listOf(LessonPhase.Playing, LessonPhase.Feedback)) return null
    val rest = queue.drop(switchStart)
    return LinkedScreens(rest, steps).arrange(order.other).takeUnless { it == rest }
}

val LessonPlayerState.canSwitchOrder get() = switched() != null
val LessonPlayerState.showOrderNotice get() = order.noticeOwed && canSwitchOrder && LinkedScreens(queue, steps).first == currentStep?.id

fun LessonPlayerState.switchOrder(now: Long): LessonPlayerState {
    val rest = switched() ?: return this
    val answered = results.isNotEmpty() || revealed.keys.any { steps[it]?.decision != null }
    val next =
        copy(
            queue = queue.take(switchStart) + rest,
            order =
                order.copy(
                    current = order.other,
                    early = if (answered) order.early else order.other,
                    late =
                        order.late || answered,
                    noticeOwed = false,
                ),
        )
    return if (position == switchStart) next.enterPosition(position, now) else next
}
