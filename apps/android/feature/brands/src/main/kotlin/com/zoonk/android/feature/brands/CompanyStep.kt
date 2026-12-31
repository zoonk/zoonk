package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.player.model.ExplanationStepContent
import com.zoonk.android.feature.player.model.GuessHook
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.feature.player.steps.GuessOptions
import com.zoonk.android.feature.player.steps.LessonStepVisual
import com.zoonk.android.feature.player.steps.ProductPicture
import com.zoonk.android.feature.player.steps.QuestionText
import com.zoonk.android.feature.player.steps.UnsupportedStepView
import com.zoonk.android.feature.player.steps.WaysCompared
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.zoonkType

internal enum class CompanyStepPart(
    val shows: Boolean,
    val says: Boolean,
) {
    Whole(shows = true, says = true),

    Shown(shows = true, says = false),

    Said(shows = false, says = true),
}

internal class CompanyStepView(
    val room: Dp,
    val isWide: Boolean,
)

@Composable
internal fun CompanyStep(
    step: LessonStep,
    part: CompanyStepPart,
    view: CompanyStepView,
    pick: String?,
    showsAnswer: Boolean,
    onPick: (String?) -> Unit,
    onPress: () -> Unit,
) {
    when (val content = step.content) {
        is StepContent.Explanation -> {
            Explained(step.image, content.content, part, view, onPress)
        }

        is StepContent.Fact -> {
            val image = step.image
            when {
                image != null -> PicturedLine(image, null, content.content.text, part, view, onPress)
                part.shows -> Lined(content.content.text) { LessonStepVisual(content.content.visual, isPlain = true) }
            }
        }

        is StepContent.Guess -> {
            Guessed(step, content.content, part, pick, showsAnswer, onPick)
        }

        else -> {
            if (part.shows) UnsupportedStepView()
        }
    }
}

@Composable
private fun Explained(
    image: StepImage?,
    content: ExplanationStepContent,
    part: CompanyStepPart,
    view: CompanyStepView,
    onPress: () -> Unit,
) {
    val compare = content.compare
    when {
        image != null -> {
            PicturedLine(image, content, content.text, part, view, onPress)
        }

        part.shows && (content.visual != null || compare != null) -> {
            Lined(content.text) {
                LessonStepVisual(content.visual, isPlain = true)
                compare?.let { WaysCompared(it) }
            }
        }

        part.shows -> {
            Line(content.text)
        }
    }
}

@Composable
private fun Lined(
    line: String,
    content: @Composable () -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
    QuestionText(line)
    content()
}

@Composable
private fun Line(
    text: String,
    modifier: Modifier = Modifier,
    textAlign: TextAlign = TextAlign.Start,
) = RichText(text, modifier, style = MaterialTheme.zoonkType.lessonText.copy(textAlign = textAlign))

/** The picture takes the room its line leaves: a phone's whole screen has to stay readable. */
@Composable
private fun PicturedLine(
    image: StepImage,
    content: ExplanationStepContent?,
    line: String,
    part: CompanyStepPart,
    view: CompanyStepView,
    onPress: () -> Unit,
) {
    val picture = @Composable { ProductPicture(image, content, onPress) }
    when (part) {
        CompanyStepPart.Shown -> {
            Box(Modifier.fillMaxWidth().wrapContentWidth().heightIn(max = view.room.coerceAtLeast(SMALLEST_PICTURE))) { picture() }
        }

        CompanyStepPart.Said -> {
            Line(line)
        }

        CompanyStepPart.Whole -> {
            // A phone's screenshot is narrower than a tablet's column, so its line stands under it.
            val align = if (view.isWide) TextAlign.Center else TextAlign.Start
            Layout(
                contents = listOf(picture, { Line(line, textAlign = align) }),
            ) { (pictures, lines), constraints ->
                val loose = constraints.copy(minWidth = 0, minHeight = 0)
                val words = lines.single().measure(loose)
                val gap = LINE_GAP.roundToPx()
                val left = (view.room.roundToPx() - words.height - gap).coerceAtLeast(SMALLEST_PICTURE.roundToPx())
                val shown = pictures.single().measure(loose.copy(maxHeight = left))
                layout(constraints.maxWidth, shown.height + gap + words.height) {
                    shown.place((constraints.maxWidth - shown.width) / 2, 0)
                    words.placeRelative(if (view.isWide) (constraints.maxWidth - words.width) / 2 else 0, shown.height + gap)
                }
            }
        }
    }
}

private val LINE_GAP = 20.dp
private val SMALLEST_PICTURE = 140.dp

@Composable
private fun Guessed(
    step: LessonStep,
    guess: GuessHook,
    part: CompanyStepPart,
    pick: String?,
    showsAnswer: Boolean,
    onPick: (String?) -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    if (part.shows) {
        step.image?.let { image ->
            Box(Modifier.align(Alignment.CenterHorizontally).heightIn(max = GUESS_PICTURE)) { ProductPicture(image, null, onPress = {}) }
        }
        LessonStepVisual(guess.visual, isPlain = true)
        QuestionText(guess.question)
    }
    if (part.says) GuessOptions(step, guess, pick, isChecked = showsAnswer, locked = showsAnswer, onPick)
}

private val GUESS_PICTURE = 280.dp
