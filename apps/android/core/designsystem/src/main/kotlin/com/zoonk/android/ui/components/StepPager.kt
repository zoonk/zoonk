package com.zoonk.android.ui.components

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

/**
 * Main's `Steps`: a few steps one at a time, with back (a button and the system's back) and Continue,
 * and the last step's own action in place of Continue, each the bar's main action. The screen shows
 * [StepDots] in its top bar. Back from the first step leaves as the screen does; its button stays, disabled. Continue says
 * [nextLabel] when the next step has a name, and the buddy's [ask] ends the bar.
 */
@Composable
fun StepPagerActions(
    count: Int,
    index: Int,
    onIndexChange: (Int) -> Unit,
    ask: (@Composable () -> Unit)? = null,
    nextLabel: String? = null,
    finalAction: @Composable (main: Modifier) -> Unit,
) {
    BackHandler(enabled = index > 0) { onIndexChange(index - 1) }

    TaskActions(back = { StepBackButton(onClick = { onIndexChange(index - 1) }, enabled = index > 0) }, ask = ask) { main ->
        if (index < count - 1) {
            Button(onClick = { onIndexChange(index + 1) }, modifier = main) { Text(nextLabel ?: stringResource(R.string.steps_continue)) }
        } else {
            finalAction(main)
        }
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
        Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleMedium)
        if (count > 1) StepDots(count, index)
    }
}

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

    val current = MaterialTheme.colorScheme.onSurface
    val other = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.2f)

    val description = stringResource(R.string.steps_progress, index + 1, count)

    Row(
        modifier.clearAndSetSemantics {
            contentDescription = description
        },
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
    ) {
        repeat(count) { step ->
            Canvas(Modifier.size(6.dp)) { drawCircle(if (step == index) current else other) }
        }
    }
}
