package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.SetFollowing
import com.zoonk.android.feature.session.SetStop
import com.zoonk.android.feature.session.StepOpenFailed
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopMark
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.isLong
import com.zoonk.android.feature.session.stopLine
import com.zoonk.android.feature.session.stopTitle
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType

/**
 * The set's stops as rows, the one at [nextKey] as the highlighted tile, then what comes after the set. [row] draws each stop,
 * passing [StopRow] the divider it's given: no hairline sits under the last row.
 */
@Composable
fun StopRows(
    stops: List<SetStop>,
    nextKey: String?,
    modifier: Modifier = Modifier,
    following: SetFollowing? = null,
    row: @Composable (stop: SetStop, isNext: Boolean, divider: Boolean) -> Unit = { stop, isNext, divider ->
        StopRow(stop, isNext, divider = divider)
    },
) {
    Column(modifier) {
        stops.forEachIndexed { index, stop ->
            key(stop.key) {
                row(stop, stop.key == nextKey, index < stops.lastIndex || following != null)
            }
        }
        following?.let { FollowingRow(it) }
    }
}

/**
 * One stop: its kind's mark, its title and its minutes. The next one is the tile, in bold with the lesson's one line or a
 * long task's facts under its title, then [footer]. One that's over is its mark and a quiet title.
 */
@Composable
fun StopRow(
    stop: SetStop,
    isNext: Boolean,
    modifier: Modifier = Modifier,
    onOpen: (() -> Unit)? = null,
    busy: Boolean = false,
    waiting: Boolean = false,
    openFailed: Boolean = false,
    locked: Boolean = false,
    mission: Boolean = false,
    divider: Boolean = true,
    footer: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
) {
    val tile = isNext && !stop.isOver
    val writing = stop.writing && !stop.isOver
    val title = stopTitle(stop)
    val style = MaterialTheme.typography.titleSmall
    val hasValue = locked || mission || stop.minutes != null || busy
    val facts = stopFacts(stop)
    val line =
        when {
            stop.kind.isLong -> {
                null
            }

            stop.kind == StopKind.Review && stop.summary == null && stop.questions != null -> {
                factsLine(stringResource(R.string.profile_questions_row_studies), stopLine(stop))
            }

            else -> {
                stopLine(stop)
            }
        }
    val hasFooter = tile && (facts.isNotEmpty() || line != null || footer != null)

    DayQueueRow(
        onClick = onOpen.takeUnless { locked && !isNext },
        modifier = modifier,
        leading = {
            if (writing) {
                CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                StopMark(stop)
            }
        },
        isNext = tile,
        waiting = waiting,
        busy = busy,
        divider = divider,
        stateDescription =
            listOfNotNull(
                stopState(stop, tile, writing, locked),
                if (mission) stringResource(R.string.today_step_counts_toward_mission) else null,
            ).joinToString(", ").ifEmpty { null },
        supporting = if (openFailed) ({ StepOpenFailed() }) else null,
        footer =
            if (hasFooter && !openFailed) {
                {
                    line?.let { ReadingText(it) }
                    if (facts.isNotEmpty()) StopFacts(facts)
                    footer?.invoke()
                }
            } else {
                null
            },
        headlineStyle = style,
        meta =
            if (stop.isOver || !hasValue) null else ({ StopValue(stop, locked, mission) }),
        trailing = trailing,
    ) {
        Text(
            if (stop.kind == StopKind.Trickster) factsLine(title, stringResource(R.string.story_kind_challenge)) else title,
            style = if (tile) style.copy(fontWeight = FontWeight.SemiBold) else LocalTextStyle.current,
            color = if (stop.isOver || locked) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
        )
    }
}

/** What comes after the set, as its last quiet row. */
@Composable
fun FollowingRow(
    following: SetFollowing,
    modifier: Modifier = Modifier,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    ListRow(
        headline = { Text(stringResource(R.string.session_set_then, following.title), color = muted) },
        modifier = modifier,
        leading = { StatusMark(MarkStatus.Todo) },
        meta = {
            Text(
                pluralStringResource(
                    R.plurals.session_set_lessons,
                    following.lessons,
                    formatNumber(following.lessons.toDouble(), currentLocale()),
                ),
                color = muted,
                style = MaterialTheme.zoonkType.data,
            )
        },
    )
}

@Composable
private fun StopValue(
    stop: SetStop,
    locked: Boolean,
    mission: Boolean,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        if (mission) {
            Icon(
                painterResource(R.drawable.ic_checklist),
                contentDescription = null,
                Modifier.size(14.dp),
                tint = MaterialTheme.zoonk.brain,
            )
        }
        val minutes = stop.minutes
        when {
            locked -> Icon(painterResource(R.drawable.ic_lock), contentDescription = null, Modifier.size(16.dp))
            minutes != null -> StopMinutes(minutes)
            !mission -> Spacer(Modifier.width(16.dp))
        }
    }
}

@Composable
private fun StopMinutes(minutes: Int) {
    Text(formatMinutes(minutes, currentLocale()), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
}

/** A long task's real size, shown before Start. */
@Composable
private fun stopFacts(stop: SetStop): List<String> {
    if (!stop.kind.isLong) return emptyList()
    return listOfNotNull(
        stop.questions?.let { pluralStringResource(R.plurals.session_block_questions, it, it) },
        if (stop.fullPaper) stringResource(R.string.session_stop_real_paper) else null,
    )
}

@Composable
private fun StopFacts(facts: List<String>) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        facts.forEach { Eyebrow(it) }
    }
}

@Composable
private fun stopState(
    stop: SetStop,
    tile: Boolean,
    writing: Boolean,
    locked: Boolean,
): String? =
    when {
        stop.status == StopStatus.Done -> stringResource(R.string.today_step_done)
        stop.status == StopStatus.Known -> stringResource(R.string.session_stop_known)
        stop.status == StopStatus.Skipped -> stringResource(R.string.today_step_skipped)
        writing -> stringResource(R.string.today_step_being_written)
        locked -> stringResource(R.string.today_step_locked)
        tile -> stringResource(R.string.today_step_next)
        else -> null
    }

/** A row of Today's list: the next one as a highlighted tile, the others over a hairline. */
@Composable
fun DayQueueRow(
    onClick: (() -> Unit)?,
    modifier: Modifier,
    leading: @Composable () -> Unit,
    isNext: Boolean = false,
    busy: Boolean = false,
    waiting: Boolean = false,
    divider: Boolean = true,
    stateDescription: String? = null,
    supporting: (@Composable () -> Unit)? = null,
    footer: (@Composable () -> Unit)? = null,
    headlineStyle: TextStyle = MaterialTheme.typography.titleSmall,
    meta: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
    headline: @Composable () -> Unit,
) {
    Column(modifier) {
        ListRow(
            headline = headline,
            onClick = onClick,
            enabled = !waiting,
            focusableWhenDisabled = waiting,
            busy = busy,
            highlighted = isNext,
            highlightColor = MaterialTheme.colorScheme.surfaceContainerHighest,
            highlightShape = RoundedCornerShape(ZoonkRadius.xl),
            stateDescription = stateDescription,
            leading = leading,
            supporting = supporting,
            footer = footer,
            headlineStyle = headlineStyle,
            meta = meta,
            trailing = trailing,
            chevron = false,
        )
        if (divider) HorizontalDivider(Modifier.padding(horizontal = LIST_ITEM_INSET))
    }
}
