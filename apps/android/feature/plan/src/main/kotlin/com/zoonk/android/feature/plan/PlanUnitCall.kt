package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.subscription.SubscribeGateSheet
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.api.models.PlanPhaseChaptersInner
import com.zoonk.api.models.PlanPhaseChaptersInnerUnitCall

/**
 * Main's `useUnitCallName`: a unit's call, named on the Plan, on Today and on its button by who the learner calls, with
 * the situation beside it once both are written; until then, by what it is.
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
        UnitCallName(stringResource(R.string.conversation_practice_call), null)
    }

/**
 * Main's `getUnitCallRail`: a unit's call sits on its unit's stretch of the line, walked behind a finished unit, so the
 * line stays whole past a call never made, and ahead of the learner's place otherwise.
 */
internal fun unitCallRail(
    phaseRail: RailState?,
    state: PlanPhaseChaptersInner.State,
): RailState? = chapterRail(phaseRail, state).let { if (it == RailState.Place) RailState.Ahead else it }

/**
 * Main's `UnitCallRow`: a unit's call, right after its unit. It opens its setup only while a day holds it, a locked one
 * says what it needs, and otherwise it only says it's there.
 */
@Composable
internal fun UnitCallRow(
    call: PlanPhaseChaptersInnerUnitCall,
    links: PlanLinks?,
    rail: RailState?,
) {
    var gate by rememberSaveable { mutableStateOf(false) }
    val todo = call.state == PlanPhaseChaptersInnerUnitCall.State.TODO
    val locked = call.locked && todo
    val block = call.block?.takeIf { todo && !locked && links != null }
    val name = unitCallName(call.characterName, call.scenarioTitle)
    val muted = !todo || locked
    val ink = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant

    ListRow(
        modifier = Modifier.rail(rail),
        headline = {
            Text(
                buildAnnotatedString {
                    append(name.title)
                    name.situation?.let {
                        withStyle(SpanStyle(color = quiet)) { append(" · $it") }
                    }
                },
                color = ink,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        },
        stateDescription =
            when (call.state) {
                PlanPhaseChaptersInnerUnitCall.State.DONE -> stringResource(R.string.plan_done)
                PlanPhaseChaptersInnerUnitCall.State.SKIPPED -> stringResource(R.string.plan_skipped)
                else -> null
            },
        leading = { UnitCallMark(call.state) },
        meta = if (todo) ({ TrailingText(sameWords(formatMinutes(call.minutes.toInt(), currentLocale()))) }) else null,
        onClick =
            when {
                locked -> ({ gate = true })
                block != null -> ({ links?.call(block.blockId.toString(), block.sessionId.toString()) })
                else -> null
            },
        trailing =
            if (locked) {
                { Icon(painterResource(R.drawable.ic_lock), contentDescription = null, Modifier.size(16.dp), tint = quiet) }
            } else {
                null
            },
        chevronSpace = true,
    )

    if (gate && links != null) UnitCallGate(onSubscribe = links::subscribe, onDismiss = { gate = false })
}

@Composable
private fun UnitCallMark(state: PlanPhaseChaptersInnerUnitCall.State) {
    when (state) {
        PlanPhaseChaptersInnerUnitCall.State.DONE -> DoneMark()
        PlanPhaseChaptersInnerUnitCall.State.SKIPPED -> StatusMark(MarkStatus.SkippedBlock)
        else -> KindMark(LearnKind.Conversation)
    }
}

/** A locked call opens what it needs: a subscription, and that the plan goes on without it. */
@Composable
private fun UnitCallGate(
    onSubscribe: () -> Unit,
    onDismiss: () -> Unit,
) {
    SubscribeGateSheet(
        title = stringResource(R.string.conversation_challenge_gate_title),
        line = stringResource(R.string.conversation_challenge_gate_line),
        onSubscribe = {
            onDismiss()
            onSubscribe()
        },
        onDismiss = onDismiss,
    )
}
