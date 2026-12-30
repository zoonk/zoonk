package com.zoonk.android.ui.components

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

/**
 * Main's `Steps`: a few steps one at a time, with back (a button and the system's back) and Continue,
 * and the last step's own action in place of Continue, each the bar's main action. The screen shows
 * [StepDots] in its top bar. Back from the first step leaves as the screen does; its button stays, disabled. Continue says
 * [nextLabel] when the next step has a name, a step's own [action] is the main one beside the quiet way on [skipLabel] names, and the buddy's [ask] ends the bar.
 */
@Composable
fun StepPagerActions(
    onBack: (() -> Unit)?,
    onNext: (() -> Unit)?,
    ask: (@Composable () -> Unit)? = null,
    nextLabel: String? = null,
    skipLabel: String? = null,
    action: (@Composable (Modifier) -> Unit)? = null,
    open: (@Composable (Modifier) -> Unit)? = null,
    finalAction: @Composable (main: Modifier) -> Unit,
) {
    BackHandler(enabled = onBack != null) { onBack?.invoke() }

    TaskActions(back = { StepBackButton(onClick = { onBack?.invoke() }, enabled = onBack != null) }, ask = ask) { main ->
        if (open != null) {
            if (onNext != null) {
                OutlinedButton(onClick = onNext) { Text(stringResource(R.string.steps_continue)) }
            } else {
                finalAction(Modifier)
            }
            open(main)
        } else if (onNext != null && skipLabel != null) {
            OutlinedButton(onClick = onNext, modifier = if (action == null) main else Modifier) { Text(skipLabel) }
        } else if (onNext != null) {
            Button(onClick = onNext, modifier = main) { Text(nextLabel ?: stringResource(R.string.steps_continue)) }
        } else {
            finalAction(if (action == null) main else Modifier)
        }
        action?.invoke(main)
    }
}

/** Main's `QuestionBack`: a task's way back one screen, a chevron as on every task's bar (the page's back is the arrow). */
@Composable
fun StepBackButton(
    onClick: () -> Unit,
    enabled: Boolean = true,
) {
    OutlinedIconButton(onClick = onClick, enabled = enabled) {
        Icon(painterResource(R.drawable.ic_chevron_left), contentDescription = stringResource(R.string.navigation_back))
    }
}

/** Main's `Steps` title: the task's name over its [StepDots], in the top bar. */
@Composable
fun StepsTitle(
    title: String,
    count: Int,
    index: Int,
) {
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            title,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.titleSmall,
        )
        if (count > 1) StepDots(count, index)
    }
}

/** Main's `StepDots`: a dash per screen, those passed in the success color, the current one paler, the rest on the track. */
@Composable
fun StepDots(
    count: Int,
    index: Int,
    modifier: Modifier = Modifier,
) {
    if (count < 2) {
        Row(modifier) {}
        return
    }

    val done = MaterialTheme.colorScheme.tertiary
    MeterParts(
        parts =
            List(count) { step ->
                MeterPart(
                    when {
                        step < index -> MeterPart.Fill.Solid(done)
                        step == index -> MeterPart.Fill.Solid(done.copy(alpha = CURRENT_DASH_ALPHA))
                        else -> MeterPart.Fill.Track
                    },
                )
            },
        modifier = modifier.width(DASHES_WIDTH),
        height = DASH_HEIGHT,
        gap = DASH_GAP,
        contentDescription = stringResource(R.string.steps_progress, index + 1, count),
    )
}

private const val CURRENT_DASH_ALPHA = 0.4f
private val DASHES_WIDTH = 96.dp
private val DASH_HEIGHT = 4.dp
private val DASH_GAP = 3.dp
