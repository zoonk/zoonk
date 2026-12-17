package com.zoonk.android.feature.plan

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import com.zoonk.android.R
import com.zoonk.android.feature.session.unitCallName
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PathUnitCall

/**
 * Main's `getUnitCallRail`: a unit's call sits on its unit's stretch of the line, walked behind a finished unit, so the
 * line stays whole past a call never made, and ahead of the learner's place otherwise.
 */
internal fun unitCallRail(
    stageRail: RailState?,
    state: PathChapter.State,
): RailState? = chapterRail(stageRail, state).let { if (it == RailState.Place) RailState.Ahead else it }

/**
 * Main's `UnitCallRow`: a unit's call, right after its unit. It opens its setup only while a day holds it, and otherwise it only says it's there.
 */
@Composable
internal fun UnitCallRow(
    call: PathUnitCall,
    links: PlanLinks?,
    rail: RailState?,
) {
    val todo = call.state == PathUnitCall.State.TODO
    val block = call.block?.takeIf { todo && links != null }
    val name = unitCallName(call.characterName, call.scenarioTitle)
    val ink = if (!todo) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant

    ListRow(
        modifier = Modifier.rail(rail),
        headline = {
            Text(
                buildAnnotatedString {
                    append(name.title)
                    name.situation?.let {
                        withStyle(SpanStyle(color = quiet)) { append("$FACT_SEPARATOR$it") }
                    }
                },
                color = ink,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        },
        stateDescription =
            when (call.state) {
                PathUnitCall.State.DONE -> stringResource(R.string.plan_done)
                PathUnitCall.State.SKIPPED -> stringResource(R.string.plan_skipped)
                else -> null
            },
        leading = { UnitCallMark(call.state) },
        meta =
            if (todo) {
                {
                    Text(
                        formatMinutes(call.minutes.toInt(), currentLocale()),
                        color = quiet,
                        style = MaterialTheme.zoonkType.data,
                        maxLines = 1,
                    )
                }
            } else {
                null
            },
        onClick = block?.let { { links?.call(it.blockId.toString(), it.sessionId.toString()) } },
        chevronSpace = true,
    )
}

@Composable
private fun UnitCallMark(state: PathUnitCall.State) {
    when (state) {
        PathUnitCall.State.DONE -> DoneMark()
        PathUnitCall.State.SKIPPED -> StatusMark(MarkStatus.SkippedBlock)
        else -> KindMark(LearnKind.Conversation)
    }
}
