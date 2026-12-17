package com.zoonk.android.feature.wait

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay
import kotlin.math.ceil

/** Short of full: a full ring means done. */
private const val MOST_SHARE = 0.9f

/** Past this the estimate is nearly spent, and a minute more would be a promise. */
private const val LAST_SECONDS = 15

private fun minutesLeft(
    seconds: Int,
    share: Float,
): Int? {
    val left = seconds * (1 - share.coerceIn(0f, 1f))
    return if (left < LAST_SECONDS) null else ceil(left / 60).toInt()
}

/**
 * Main's `useMinutesLeft`: what's left of a wait that usually takes [seconds], read from its ring's [share]. The ring
 * only eases toward its end, so once the estimate has run out by the clock, [runsFor] seconds from [since] (the run's
 * start, or the screen's opening when there is none), no time is shown.
 */
@Composable
fun rememberMinutesLeft(
    seconds: Int,
    share: Float,
    since: Long?,
    runsFor: Int = seconds,
): Int? {
    val opened = rememberSaveable { System.currentTimeMillis() }
    val endsAt = (since ?: opened) + runsFor * 1000L
    var ranOut by remember(endsAt) { mutableStateOf(System.currentTimeMillis() >= endsAt) }
    LaunchedEffect(endsAt) {
        delay(endsAt - System.currentTimeMillis())
        ranOut = true
    }
    return if (ranOut) null else minutesLeft(seconds, share)
}

/** Main's `WaitPanel`: the strip's surface, with anything the strip offers ([TryLessonRow]) under its line. */
@Composable
fun WaitPanel(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Column(
        modifier
            .fillMaxWidth()
            .clip(shape)
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape),
        content = content,
    )
}

/**
 * Main's `WaitStrip`: what is on its way, its ring and the time left. A tap shows its [steps] in a sheet.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WaitStrip(
    label: String,
    minutes: Int?,
    share: Float,
    steps: @Composable ColumnScope.() -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    children: @Composable ColumnScope.() -> Unit = {},
) {
    var open by rememberSaveable { mutableStateOf(false) }
    WaitPanel(modifier) {
        Row(
            Modifier
                .fillMaxWidth()
                .clickable(enabled = enabled, role = Role.Button) { open = true }
                .semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }
                .padding(LINE_PADDING),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // Something still being written never fills the ring, and past its estimate the ring turns instead.
            GoalRing(share.coerceAtMost(MOST_SHARE), size = MARK_SIZE * glyphScale(), moving = minutes == null) {
                Icon(
                    painterResource(R.drawable.ic_menu_book),
                    contentDescription = null,
                    modifier = Modifier.size(ICON_SIZE * glyphScale()),
                    tint = MaterialTheme.colorScheme.onTertiaryContainer,
                )
            }
            Text(label, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
            minutes?.let {
                Text(
                    stringResource(R.string.wait_about_time, formatDuration(it * 60L, currentLocale())),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.zoonkType.data.withTabularFigures(),
                )
            }
        }
        children()
    }
    if (open) {
        ModalBottomSheet(onDismissRequest = { open = false }) {
            Column(
                Modifier.verticalScroll(rememberScrollState()).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Text(label, Modifier.semantics { heading() }, style = MaterialTheme.zoonkType.sheetTitle)
                steps()
            }
        }
    }
}

/** Never a check, which means done: what's ready is something to play. [arrives] settles it in once. */
@Composable
fun ReadyMark(arrives: Boolean = false) {
    val scale = remember { Animatable(if (arrives) SETTLE_FROM else 1f) }
    LaunchedEffect(Unit) { if (arrives) scale.animateTo(1f, tween(SETTLE_MILLIS, easing = ZoonkMotion.EaseSpring)) }
    Box(
        Modifier
            .size(MARK_SIZE * glyphScale())
            .scale(scale.value)
            .clip(CircleShape)
            .background(MaterialTheme.colorScheme.surface)
            .border(2.dp, MaterialTheme.colorScheme.tertiary, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            painterResource(R.drawable.ic_play_arrow),
            contentDescription = null,
            modifier = Modifier.size(ICON_SIZE * glyphScale()),
            tint = MaterialTheme.colorScheme.onTertiaryContainer,
        )
    }
}

/**
 * Main's `ReadyStrip`: what's ready, on a tint. With [onClick] the strip is a way in itself; without one the bar has the
 * only way in. [arrives] lands its mark, once, for what became ready while the learner was here.
 */
@Composable
fun ReadyStrip(
    title: String,
    modifier: Modifier = Modifier,
    facts: String? = null,
    arrives: Boolean = false,
    onClick: (() -> Unit)? = null,
    children: @Composable ColumnScope.() -> Unit = {},
) {
    WaitPanel(modifier) {
        Row(
            Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = READY_TINT))
                .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
                .semantics(mergeDescendants = true) {}
                .padding(LINE_PADDING),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            ReadyMark(arrives)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall)
                facts?.let {
                    Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data.withTabularFigures())
                }
            }
        }
        children()
    }
}

@Composable
fun lessonOneFacts(minutes: Int?): String =
    factsLine(stringResource(R.string.wait_lesson_one), minutes?.let { formatDuration(it * 60L, currentLocale()) })

/**
 * Says what arrived, once, without moving focus, over [content]: the announcement takes no place of its own, which in a
 * spaced column would push what follows down by a gap.
 */
@Composable
fun Announced(
    words: String?,
    content: @Composable () -> Unit,
) {
    Box {
        content()
        ActivityAnnouncement(words.orEmpty())
    }
}

/** Main's `LessonOneReadyStatus`: tells TalkBack lesson 1 is ready, once, when it got ready while this wait was open. */
@Composable
fun LessonOneReadyStatus(
    ready: Boolean,
    content: @Composable () -> Unit,
) {
    val openedReady = remember { ready }
    Announced(stringResource(R.string.wait_lesson_one_ready).takeIf { ready && !openedReady }, content)
}

/** Main's `StoppedStrip`: the wait failed or lost its connection, with its way to go on. */
@Composable
fun StoppedStrip(
    failure: GenerationFailure,
    onRetry: (() -> Unit)?,
    modifier: Modifier = Modifier,
    children: @Composable ColumnScope.() -> Unit = {},
) {
    val lost = failure == GenerationFailure.Connection
    WaitPanel(modifier) {
        Row(
            Modifier
                .fillMaxWidth()
                .semantics { liveRegion = LiveRegionMode.Assertive }
                .padding(LINE_PADDING),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .size(MARK_SIZE * glyphScale())
                    .clip(CircleShape)
                    .background(MaterialTheme.zoonk.warning.copy(alpha = WARNING_TINT))
                    .border(2.dp, MaterialTheme.zoonk.warning, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painterResource(if (lost) R.drawable.ic_wifi_off else R.drawable.ic_error),
                    contentDescription = null,
                    modifier = Modifier.size(ICON_SIZE * glyphScale()),
                    tint = MaterialTheme.zoonk.warningText,
                )
            }
            Text(
                stringResource(if (lost) R.string.generation_connection_lost else R.string.generation_failed_ours),
                Modifier.weight(1f),
                style = MaterialTheme.typography.titleSmall,
            )
            if (onRetry != null) {
                OutlinedButton(onClick = onRetry, size = ButtonSize.Small) {
                    Text(stringResource(if (lost) R.string.generation_reconnect else R.string.generation_try_again))
                }
            }
        }
        children()
    }
}

@Composable
fun TryLessonRow(
    onOpen: () -> Unit,
    enabled: Boolean = true,
) {
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clickable(enabled = enabled, role = Role.Button, onClick = onOpen)
            .padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.width(MARK_SIZE * glyphScale()), contentAlignment = Alignment.Center) {
            Icon(
                painterResource(R.drawable.ic_play_arrow),
                contentDescription = null,
                modifier = Modifier.size(ICON_SIZE * glyphScale()),
            )
        }
        Text(stringResource(R.string.wait_try_lesson), Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        ListRowChevron()
    }
}

private val LINE_PADDING = 12.dp
private val MARK_SIZE = 40.dp
private val ICON_SIZE = 16.dp
private const val READY_TINT = 0.6f
private const val WARNING_TINT = 0.12f

/** Main's `animate-settle` from `--settle-from`. */
private const val SETTLE_FROM = 0.5f
private const val SETTLE_MILLIS = 650
