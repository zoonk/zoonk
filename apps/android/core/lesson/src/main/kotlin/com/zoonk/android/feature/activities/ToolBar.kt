package com.zoonk.android.feature.activities

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.story.LocalStoryHost
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.LocalButtonSize
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.labelCased
import com.zoonk.android.ui.richtext.RichText

/** The tool's own action while the screen waits for something other than Check: a program to run, a sound to hear. */
data class ToolAction(
    val label: String,
    /** Pressing it makes something happen on the screen, to be watched or heard. */
    val plays: Boolean,
    val busy: Boolean,
    val enabled: Boolean,
    val press: () -> Unit,
)

/**
 * What came out of something the learner pressed or tried: what it was ([word], "Not quite" without one) and why, or what to
 * change ([line]). A try that didn't work is never a mistake: the tool still holds it, and the learner goes on from there.
 */
data class ToolResult(
    val word: String? = null,
    val line: AnnotatedString? = null,
    val tone: FeedbackTone = FeedbackTone.Almost,
    val replay: (() -> Unit)? = null,
    val isReplaying: Boolean = false,
)

/** What the tool on screen puts in the screen's bar. */
@Stable
class ToolBar {
    /** Whether the screen's tool is there: until then, nobody knows whether the action is the tool's or the lesson's. */
    var isReady by mutableStateOf(false)

    var action by mutableStateOf<ToolAction?>(null)
        internal set

    var result by mutableStateOf<ToolResult?>(null)
        internal set

    /** Something small beside the main action, such as hearing the sound again. */
    var side by mutableStateOf<(@Composable () -> Unit)?>(null)
        internal set
}

/** The bar a tool's action goes in; null where a tool sits inside a page with an action of its own. */
val LocalToolBar = staticCompositionLocalOf<ToolBar?> { null }

@Composable
internal fun BarAction(
    label: String,
    onPress: () -> Unit,
    plays: Boolean = false,
    busy: Boolean = false,
    enabled: Boolean = true,
) {
    val press by rememberUpdatedState(onPress)
    val action = remember(label, plays, busy, enabled) { ToolAction(label, plays, busy, enabled) { press() } }
    val bar = LocalToolBar.current
    if (bar == null) {
        ToolButton(action, Modifier.fillMaxWidth(), ButtonSize.Large)
        return
    }
    SideEffect { bar.action = action }
    DisposableEffect(bar, action) { onDispose { if (bar.action === action) bar.action = null } }
}

@Composable
internal fun BarResult(result: ToolResult?) {
    val bar = LocalToolBar.current ?: return
    val replay by rememberUpdatedState(result?.replay)
    val shown =
        remember(result?.copy(replay = null), result?.replay != null) { result?.copy(replay = result.replay?.let { { replay?.invoke() } }) }
    SideEffect { bar.result = shown }
    DisposableEffect(bar, shown) { onDispose { if (bar.result === shown) bar.result = null } }
}

@Composable
internal fun BarSide(content: @Composable () -> Unit) {
    val bar = LocalToolBar.current
    if (bar == null) {
        content()
        return
    }
    DisposableEffect(bar) {
        bar.side = content
        onDispose { if (bar.side === content) bar.side = null }
    }
}

@Composable
fun ToolButton(
    action: ToolAction,
    modifier: Modifier = Modifier,
    size: ButtonSize = LocalButtonSize.current,
    trailingIcon: (@Composable () -> Unit)? = null,
) {
    Button(
        onClick = action.press,
        modifier = modifier,
        enabled = action.enabled,
        busy = action.busy,
        size = size,
        leadingIcon = if (action.plays) ({ ButtonIcon(R.drawable.ic_play_arrow) }) else null,
        trailingIcon = trailingIcon.takeUnless { action.plays },
    ) { Text(action.label) }
}

/** A tool that can't do its thing now doesn't keep the learner on the screen. */
@Composable
internal fun SkipShown(shown: ShownWords) = LaunchedEffect(Unit) { shown.onDone() }

/** What the bar says once a tool has done its thing by itself: the lesson's words, or the tool's own. */
@Composable
internal fun ShownResult(
    shown: ShownWords?,
    word: String?,
    line: AnnotatedString? = null,
    isReplaying: Boolean = false,
    replay: () -> Unit,
) {
    // It's on the screen only once the tool has finished.
    LaunchedEffect(Unit) { shown?.onDone?.invoke() }
    BarResult(ToolResult(shown?.word ?: word, shown?.line?.let(::AnnotatedString) ?: line, FeedbackTone.Neutral, replay, isReplaying))
}

/** What came out, and why, with a way to see it again at the end of its line. */
@Composable
fun ToolVerdict(result: ToolResult) {
    VerdictBar(result.tone, Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
        VerdictHeader(result.word?.labelCased(currentLocale()) ?: stringResource(R.string.player_verdict_incorrect)) {
            result.replay?.let { SeeAgain(enabled = !result.isReplaying, it) }
        }
        result.line?.takeIf { it.isNotBlank() }?.let { line ->
            val style = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurface)
            val modifier = Modifier.padding(top = 8.dp)
            if (line.spanStyles.isEmpty()) {
                RichText(line.text, modifier, style = style, marksTerms = true)
            } else {
                Text(line, modifier, style = style)
            }
        }
    }
}

@Composable
fun SeeAgain(
    enabled: Boolean,
    onClick: () -> Unit,
) {
    Icon(
        painterResource(R.drawable.ic_replay),
        contentDescription = stringResource(R.string.player_see_again),
        modifier = Modifier.clickable(enabled = enabled, role = Role.Button, onClick = onClick).size(REPLAY_ICON),
        tint = MaterialTheme.colorScheme.onSurface.copy(alpha = if (enabled) 1f else WAITING),
    )
}

private val REPLAY_ICON = 20.dp
private const val WAITING = 0.5f

/** The lesson's own sound for a miss, for a tool that knows of one before any answer is graded. */
@Composable
internal fun rememberMissSound(): () -> Unit {
    val host = LocalStoryHost.current
    val view = LocalView.current
    val silent = !host.soundsOn()
    LaunchedEffect(host.sounds) { host.sounds?.preload(listOf(SoundCue.Miss)) }
    return { host.sounds?.play(SoundCue.Miss, view, silent) }
}
