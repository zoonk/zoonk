package com.zoonk.android.feature.howitworks

import androidx.annotation.DrawableRes
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.feature.wait.Announced
import com.zoonk.android.feature.wait.PressGuard
import com.zoonk.android.feature.wait.pressGuard
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.StepDots
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.isLargeText

class StoryWait(
    @param:DrawableRes val icon: Int,
    val title: String,
    val ready: Boolean,
    val share: Float,
    /** About how long is left; null past the usual time. */
    val minutesLeft: Int?,
)

/**
 * Main's `HowItWorks`, what a plan comes with, one thing a screen: a drawing, what the learner gets and a line on what it
 * means. Nothing asks them anything or moves on by itself. Its bar is [HowItWorksActions]. Under a page's own title
 * ([titled]) it heads a section.
 */
@Composable
fun HowItWorks(
    story: Story,
    facts: StoryFacts,
    wait: StoryWait? = null,
    titled: Boolean = false,
) {
    val beat = story.beat
    // The one they came back to is there already; only a press lands the next.
    val opened = remember { beat }
    val top = remember { BringIntoViewRequester() }

    // Where the window is too short for all of it, each press starts the next one at its top.
    LaunchedEffect(beat) {
        // A screen built again gives its bar its height a frame after the page.
        repeat(LAYOUT_FRAMES) { withFrameNanos {} }
        top.bringIntoView()
    }

    val picture = @Composable { modifier: Modifier ->
        key(beat) { Box(modifier) { CelebrationScope(play = beat != opened) { BeatPicture(beat, facts) } } }
    }
    val dots = @Composable { StepDots(story.count, story.index, Modifier.width(128.dp)) }
    val tall = windowAdaptiveInfo().windowSizeClass.isHeightAtLeastBreakpoint(WindowSizeClass.HEIGHT_DP_MEDIUM_LOWER_BOUND)
    val words = @Composable { BeatWords(beat, small = titled || !tall, announced = beat != opened) }

    val start = Modifier.bringIntoViewRequester(top)
    val drawing = if (wait == null) start else Modifier

    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        wait?.let { WaitLine(it, start) }

        if (tall) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                picture(drawing)
                dots()
            }
            words()
        } else {
            // A phone on its side has room for one or the other, so the words go beside the drawing.
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                picture(drawing.weight(1f))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    words()
                    dots()
                }
            }
        }
    }
}

@Composable
private fun BeatWords(
    beat: Beat,
    small: Boolean,
    announced: Boolean,
) {
    val title = stringResource(beat.title)
    val text = stringResource(beat.text)

    Announced("$title. $text".takeIf { announced }) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            WholeWordsText(
                title,
                if (small) MaterialTheme.typography.titleLarge else MaterialTheme.typography.headlineMedium,
                Modifier.pageTitle().semantics {
                    heading()
                    paneTitle = title
                },
            )
            Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        }
    }
}

@Composable
private fun WaitLine(
    wait: StoryWait,
    modifier: Modifier = Modifier,
) {
    val ring = 28.dp * glyphScale()
    val style = MaterialTheme.typography.bodyMedium
    val minutes = wait.minutesLeft?.takeIf { !wait.ready }
    val left = minutes?.let { stringResource(R.string.wait_about_time, formatDuration(it * 60L, currentLocale())) }
    val quiet = SpanStyle(color = MaterialTheme.colorScheme.onSurfaceVariant)

    Row(
        modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (wait.ready) {
            val settle by rememberArrival(SETTLE_MILLIS, ZoonkMotion.EaseSpring)
            Box(
                Modifier
                    .graphicsLayer {
                        alpha = settle.coerceIn(0f, 1f)
                        scaleX = SETTLE_FROM + (1 - SETTLE_FROM) * settle
                        scaleY = scaleX
                    }.size(ring)
                    .border(2.dp, MaterialTheme.colorScheme.tertiary, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painterResource(wait.icon),
                    null,
                    Modifier.size(ring * READY_ICON_SHARE),
                    tint = MaterialTheme.colorScheme.onTertiaryContainer,
                )
            }
        } else {
            GoalRing(wait.share, size = ring, moving = wait.minutesLeft == null)
        }
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Medium)) { append(wait.title) }
                left?.let { withStyle(quiet) { append("  $it") } }
            },
            Modifier.weight(1f, fill = false),
            maxLines = if (isLargeText()) Int.MAX_VALUE else 1,
            overflow = TextOverflow.Ellipsis,
            style = style,
        )
    }
}

/**
 * The story's bar: the press that opens the next beat, with Skip over it until the last. What the
 * learner waited for, once ready, takes the main button ([open]), and the story's own press becomes the quiet one.
 * [guard] holds back a press made as it arrived.
 */
@Composable
fun HowItWorksActions(
    story: Story,
    guard: PressGuard? = null,
    open: (@Composable (main: Modifier) -> Unit)? = null,
) {
    val next = stringResource(R.string.how_it_works_next)
    val guarded = { action: () -> Unit -> guard?.guarded(action) ?: action }

    TaskActions { main ->
        if (open != null) {
            if (!story.isOver) {
                QuietAction(onClick = guarded(story::press), modifier = Modifier.pressGuard(guard)) { Text(next) }
            }
            open(main)
        } else {
            if (!story.isOver) {
                QuietAction(onClick = guarded(story::skip), modifier = Modifier.pressGuard(guard)) {
                    Text(stringResource(R.string.onboarding_skip))
                }
            }
            Button(onClick = guarded(story::press), modifier = main.pressGuard(guard)) {
                Text(if (story.isOver) stringResource(R.string.onboarding_done) else next)
            }
        }
    }
}

private const val SETTLE_FROM = 0.5f
private const val LAYOUT_FRAMES = 2
private const val READY_ICON_SHARE = 0.6f
