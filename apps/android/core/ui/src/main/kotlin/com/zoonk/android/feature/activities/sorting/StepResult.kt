package com.zoonk.android.feature.activities.sorting

data class StepResult(
    val id: String,
    val learnerPosition: Int?,
    val position: Int,
)

fun stepResults(
    expected: List<String>,
    order: List<String>,
): List<StepResult> =
    expected.mapIndexed { index, id ->
        StepResult(id, order.indexOf(id).takeIf { it >= 0 }?.plus(1), index + 1)
    }
