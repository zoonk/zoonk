package com.zoonk.android.feature.stages

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.api.models.LearnerSummaryGoal

@Composable
@Suppress("MainActionInPage") // Opens a menu, which its caller places.
fun ActiveGoalsMenu(
    goals: List<LearnerSummaryGoal>,
    onSwitchGoal: (LearnerSummaryGoal) -> Unit,
    modifier: Modifier = Modifier,
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    Box {
        Button(onClick = { expanded = true }, modifier = modifier) { Text(stringResource(R.string.goal_switcher_your_goals)) }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            goals.filter { it.status == LearnerSummaryGoal.Status.ACTIVE && it.kind != LearnerSummaryGoal.Kind.EXPLAIN }.forEach { goal ->
                DropdownMenuItem(
                    text = { Text(goal.displayName) },
                    onClick = {
                        expanded = false
                        onSwitchGoal(goal)
                    },
                )
            }
        }
    }
}
