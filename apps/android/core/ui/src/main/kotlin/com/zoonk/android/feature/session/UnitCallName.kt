package com.zoonk.android.feature.session

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R

/**
 * Main's `useUnitCallName`: a unit's call, named on the Plan, on Today and on its button by who the learner calls, with
 * the situation beside it once both are written; until then, by its kind, as Today names it.
 */
data class UnitCallName(
    val title: String,
    val situation: String?,
)

@Composable
fun unitCallName(
    characterName: String?,
    scenarioTitle: String?,
): UnitCallName =
    if (characterName != null) {
        UnitCallName(stringResource(R.string.conversation_call, characterName), scenarioTitle)
    } else {
        UnitCallName(stringResource(R.string.session_block_call), null)
    }
