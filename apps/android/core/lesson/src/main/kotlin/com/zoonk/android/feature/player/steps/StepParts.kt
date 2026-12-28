package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.data.recode
import com.zoonk.android.feature.player.engine.isOwnPictureDrawing
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepVisual
import com.zoonk.android.feature.questions.ItemText
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.ui.components.LessonVisual
import com.zoonk.android.ui.components.PendingPicture
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.android.ui.components.PictureShape
import com.zoonk.android.ui.components.PrivatePicture
import com.zoonk.android.ui.richtext.findCodeFenceLines
import com.zoonk.android.ui.richtext.findMarkdownTableLines
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import com.zoonk.android.ui.theme.zoonkType

/**
 * Main's `LessonStepPicture`: the picture, centered in a compact window and start-aligned otherwise,
 * a placeholder in its place while it's drawn, and on a question whose picture never came, its
 * description instead.
 */
@Composable
fun StepPicture(
    step: LessonStep,
    frame: PictureFrame,
) {
    val image = step.image
    val picture = step.picture
    val wide = windowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND)
    val modifier = Modifier.fillMaxWidth().wrapContentWidth(if (wide) Alignment.Start else Alignment.CenterHorizontally)

    when {
        image != null -> PrivatePicture(image.url, image.alt, image.width, image.height, frame, modifier, PictureShape.Landscape)
        step.isOwnPictureDrawing -> StepPicturePending(frame, picture?.alt?.takeIf { frame == PictureFrame.Question }, modifier)
        frame == PictureFrame.Question && picture != null -> DescribedPicture(picture.alt)
    }
}

@Composable
private fun StepPicturePending(
    frame: PictureFrame,
    alt: String?,
    modifier: Modifier,
) {
    PendingPicture(frame, modifier, PictureShape.Landscape) {
        Column(
            modifier = Modifier.weight(1f).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Icon(painterResource(R.drawable.ic_image), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(
                stringResource(R.string.player_drawing_picture),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            if (alt != null) {
                Text(
                    alt,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}

@Composable
internal fun DescribedPicture(alt: String) {
    Surface(color = MaterialTheme.colorScheme.surfaceContainer, shape = MaterialTheme.shapes.medium) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(painterResource(R.drawable.ic_image), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(alt, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

/** [compact] on a screen that asks something, so a map keeps its legend beside it and the question stays in view. */
@Composable
fun LessonStepVisual(
    visual: StepVisual?,
    compact: Boolean = false,
) {
    val shown = remember(visual) { visual?.recode<StepVisual, LessonVisual>() } ?: return
    LessonVisual(shown, compact = compact)
}

/**
 * A question with a table of data or code above it: main splits them off so the question reads as
 * one sentence, its last run of sentences (`splitQuestionData`).
 */
fun splitQuestionData(text: String): Pair<String?, String> {
    val lines = text.lines()
    val dataLines = findMarkdownTableLines(lines) + findCodeFenceLines(lines)

    if (dataLines.isEmpty()) return null to text

    val isProse = { index: Int -> index !in dataLines && lines[index].isNotBlank() }
    val end = lines.indices.lastOrNull(isProse) ?: return text to ""
    val start = (lines.indices.lastOrNull { it < end && !isProse(it) } ?: -1) + 1
    val data = (lines.take(start) + lines.drop(end + 1)).joinToString("\n").trim()

    return data to lines.subList(start, end + 1).joinToString("\n")
}

/** Whether the lesson shows the current screen's verdict, as main's `data-phase="feedback"`. */
internal val LocalStepChecked = compositionLocalOf { false }

/**
 * A question as a TalkBack heading, with any table of data or code above it; a reveal scrolls it away whole.
 * Once checked it steps back, so the eye goes to the verdict.
 */
@Composable
fun QuestionText(text: String) {
    val (data, question) = remember(text) { splitQuestionData(text) }

    if (data != null) ContextText(data)
    if (question.isNotBlank()) {
        QuestionTitle(text = question, graded = LocalStepChecked.current)
    }
}

/**
 * A lesson's question, between what it's about and its answers. On a spread it goes with its answers, right over them,
 * when the screen [hasSupport] to read or look at on the page before the fold, so a tall text or chart never pushes it out
 * of sight; with nothing to face, it leads.
 */
@Composable
internal fun AskedQuestion(
    text: String,
    hasSupport: Boolean,
    part: StepPart,
) {
    val (data, question) = remember(text) { splitQuestionData(text) }
    val overAnswers = hasSupport || data != null

    if (part.showsScreen) ContextText(data)
    if (if (overAnswers) part.showsTurn else part.showsScreen) QuestionText(question)
}

@Composable
fun ContextText(text: String?) {
    if (text.isNullOrBlank()) return
    ItemText(text, style = MaterialTheme.zoonkType.context)
}
