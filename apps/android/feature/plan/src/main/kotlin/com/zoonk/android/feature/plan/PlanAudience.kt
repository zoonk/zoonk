package com.zoonk.android.feature.plan

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.GoalAudience

private const val PRACTITIONER = "practitioner"
private const val GENERAL = "general"

private class AudienceChoice(
    val audience: String,
    @param:StringRes val detail: Int,
)

private val AUDIENCE_CHOICES =
    listOf(
        AudienceChoice(PRACTITIONER, R.string.plan_audience_practitioner_detail),
        AudienceChoice(GENERAL, R.string.plan_audience_general_detail),
    )

private val GoalAudience.shown: String
    get() = switching?.value ?: built.value

/**
 * Under the pick, what it promises; while its lessons are written, or after writing them stopped, how that's going
 * instead, with Today's and Plan's mark for it, since the promise isn't true yet. A failed pick's Try again is a line
 * of its own in the pick's row, so it reads as the pick's.
 */
@Composable
private fun AudienceLines(
    choice: AudienceChoice,
    audience: GoalAudience,
    edits: PlanEdits,
) {
    val rebuild = audience.rebuild.takeIf { choice.audience == audience.shown && audience.switching != null }

    when (rebuild) {
        GoalAudience.Rebuild.PREPARING -> {
            MarkedLine(stringResource(R.string.country_rebuild_title)) {
                CircularProgressIndicator(Modifier.size(12.dp).semantics { hideFromAccessibility() }, strokeWidth = 1.5.dp)
            }
        }

        GoalAudience.Rebuild.FAILED -> {
            MarkedLine(stringResource(R.string.country_rebuild_failed_title)) {
                Icon(painterResource(R.drawable.ic_warning), contentDescription = null, tint = MaterialTheme.zoonk.warning)
            }
            OutlinedButton(
                onClick = edits.retryAudienceRebuild,
                busy = edits.isPending(PlanPart.AudienceRebuild),
                enabled = !edits.isPending(PlanPart.AudienceRebuild),
                size = ButtonSize.Small,
                leadingIcon = { ButtonIcon(R.drawable.ic_refresh) },
                modifier = Modifier.padding(top = 8.dp),
            ) {
                Text(stringResource(R.string.plan_try_again))
            }

            if (edits.hasFailed(PlanPart.AudienceRebuild)) SaveFailedText()
        }

        else -> {
            Text(stringResource(choice.detail))
        }
    }
}

/** A description led by a mark the size of its words' line. */
@Composable
private fun MarkedLine(
    text: String,
    mark: @Composable () -> Unit,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(14.dp), contentAlignment = Alignment.Center, propagateMinConstraints = true) { mark() }
        Text(text)
    }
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
                label = audienceName(practitioner = choice.audience == PRACTITIONER),
                description = null,
                selected = choice.audience == audience.shown,
                onSelect = { if (choice.audience != audience.shown) asking = choice.audience },
                enabled = !pending,
                supporting = { AudienceLines(choice, audience, edits) },
            )
        }
    }

    asking?.let { picked ->
        var attempted by rememberSaveable(picked) { mutableStateOf(false) }
        val practitioner = picked == PRACTITIONER
        PlanChangeDialog(
            title = audienceQuestion(practitioner),
            confirmLabel = stringResource(R.string.plan_apply),
            pending = pending,
            onConfirm = {
                attempted = true
                edits.setAudience(picked)
            },
            onCancel = { asking = null },
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    stringResource(if (practitioner) R.string.plan_effect_audience_practitioner else R.string.plan_effect_audience_general),
                )
                if (attempted && edits.hasFailed(PlanPart.Audience)) SaveFailedText()
            }
        }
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
        leading = { PlaceMark(R.drawable.ic_work) },
    )
}
