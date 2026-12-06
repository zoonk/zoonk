package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.TextButton
import com.zoonk.api.models.GoalAudience

private const val PRACTITIONER = "practitioner"
private const val GENERAL = "general"

/** What the learner's choice shows: the audience being written for, else the one written for. */
private val GoalAudience.shown: String
    get() = switching?.value ?: built.value

/**
 * Main's `PlanAudienceChoice`: whom the lessons are written for, as the learner says it about
 * themselves. A new answer rebuilds the plan, so it asks first; the old answer stays picked until
 * the new one saves, and the question closes once the server has it.
 */
@Composable
internal fun PlanAudienceChoice(
    audience: GoalAudience,
    edits: PlanEdits,
    modifier: Modifier = Modifier,
) {
    var asking by rememberSaveable { mutableStateOf<String?>(null) }
    val pending = edits.isPending(PlanPart.Audience)
    ActOn(edits.outcomes.audienceSaved) { asking = null }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionLabel(stringResource(R.string.plan_audience_title))
        Column(Modifier.selectableGroup()) {
            listOf(PRACTITIONER, GENERAL).forEach { option ->
                ChoiceRow(
                    label =
                        stringResource(
                            if (option ==
                                PRACTITIONER
                            ) {
                                R.string.plan_audience_practitioner
                            } else {
                                R.string.plan_audience_general
                            },
                        ),
                    description =
                        stringResource(
                            if (option ==
                                PRACTITIONER
                            ) {
                                R.string.plan_audience_practitioner_detail
                            } else {
                                R.string.plan_audience_general_detail
                            },
                        ),
                    selected = option == audience.shown,
                    onSelect = { if (option != audience.shown) asking = option },
                    enabled = !pending,
                )
            }
        }
    }

    asking?.let { picked ->
        AlertDialog(
            onDismissRequest = { if (!pending) asking = null },
            title = { Text(stringResource(R.string.plan_audience_change_title)) },
            text = {
                Text(
                    stringResource(
                        if (picked == PRACTITIONER) R.string.plan_audience_change_practitioner else R.string.plan_audience_change_general,
                    ),
                )
            },
            confirmButton = {
                TextButton(busy = pending, enabled = !pending, onClick = { edits.setAudience(picked) }) {
                    Text(stringResource(R.string.plan_audience_change_confirm))
                }
            },
            dismissButton = {
                TextButton(onClick = { asking = null }, enabled = !pending) { Text(stringResource(R.string.plan_cancel)) }
            },
        )
    }
}
