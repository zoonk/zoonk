package com.zoonk.android.feature.plan

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.api.models.GoalAudience

private const val PRACTITIONER = "practitioner"
private const val GENERAL = "general"

private class AudienceChoice(
    val audience: String,
    @param:StringRes val label: Int,
    @param:StringRes val detail: Int,
)

private val AUDIENCE_CHOICES =
    listOf(
        AudienceChoice(PRACTITIONER, R.string.plan_audience_practitioner, R.string.plan_audience_practitioner_detail),
        AudienceChoice(GENERAL, R.string.plan_audience_general, R.string.plan_audience_general_detail),
    )

private val GoalAudience.shown: String
    get() = switching?.value ?: built.value

/** Under the pick, what it promises; while its lessons are written, or after writing them stopped, how that's going. */
@StringRes
private fun GoalAudience.pickedLine(choice: AudienceChoice): Int =
    when {
        choice.audience != shown || switching == null -> choice.detail
        rebuild == GoalAudience.Rebuild.PREPARING -> R.string.country_rebuild_title
        rebuild == GoalAudience.Rebuild.FAILED -> R.string.country_rebuild_failed_title
        else -> choice.detail
    }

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
        SectionLabel(stringResource(R.string.plan_audience_section))
        ChoiceRows(AUDIENCE_CHOICES, selected = { it.audience == audience.shown }) { choice ->
            ChoiceRow(
                label = stringResource(choice.label),
                description = stringResource(audience.pickedLine(choice)),
                selected = choice.audience == audience.shown,
                onSelect = { if (choice.audience != audience.shown) asking = choice.audience },
                enabled = !pending,
            )
        }
        if (audience.switching != null && audience.rebuild == GoalAudience.Rebuild.FAILED) {
            OutlinedButton(
                onClick = edits.retryCountryRebuild,
                busy = edits.isPending(PlanPart.CountryRebuild),
                enabled = !edits.isPending(PlanPart.CountryRebuild),
                size = ButtonSize.Small,
                leadingIcon = { ButtonIcon(R.drawable.ic_refresh) },
            ) {
                Text(stringResource(R.string.generation_try_again))
            }
        }
    }

    asking?.let { picked ->
        val practitioner = picked == PRACTITIONER
        AlertDialog(
            onDismissRequest = { if (!pending) asking = null },
            title = { Text(audienceQuestion(practitioner)) },
            text = {
                Text(
                    stringResource(if (practitioner) R.string.plan_effect_audience_practitioner else R.string.plan_effect_audience_general),
                )
            },
            confirmButton = {
                TextButton(busy = pending, enabled = !pending, onClick = { edits.setAudience(picked) }) {
                    Text(stringResource(R.string.plan_apply))
                }
            },
            dismissButton = {
                TextButton(onClick = { asking = null }, enabled = !pending) { Text(stringResource(R.string.plan_cancel)) }
            },
        )
    }
}

/**
 * Lessons written for professionals, as a row on the Plan that opens the choice: a wrong call costs the whole plan, so
 * it's in sight where the plan is. Lessons for everyone say nothing.
 */
@Composable
internal fun PlanAudienceRow(
    audience: GoalAudience?,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    if (audience?.built?.value != PRACTITIONER) return
    ListRow(
        headline = { Text(audienceName(practitioner = true)) },
        modifier = modifier,
        onClick = onOpen,
        leading = { Icon(painterResource(R.drawable.ic_work), contentDescription = null) },
    )
}
