package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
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
import com.zoonk.android.feature.player.steps.ProductPlace
import com.zoonk.android.feature.player.steps.QuestionText
import com.zoonk.android.feature.player.steps.UnsupportedStepView
import com.zoonk.android.feature.player.steps.WaysCompared
import com.zoonk.android.feature.player.steps.isSort
import com.zoonk.android.feature.player.steps.shownRatio
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.WordsAndFigures
import com.zoonk.android.ui.richtext.splitAtFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PlayableLibraryStepExplanationContentPlace

/** What of a screen a page has: all of it, or one side of where two pages meet. */
internal enum class CompanyStepPart(
    val hasFirst: Boolean,
    val hasSecond: Boolean,
) {
    Whole(hasFirst = true, hasSecond = true),

    First(hasFirst = true, hasSecond = false),

    Second(hasFirst = false, hasSecond = true),
}

/** The code and tables a screen's words are about, which a wide screen sets beside them. */
internal val LessonStep.figures: WordsAndFigures?
    get() =
        (content as? StepContent.Explanation)
            ?.content
            ?.takeIf {
                image == null && it.visual == null && it.compare == null && it.place == null
            }?.let { splitAtFigures(it.text) }

/**
 * What to do stands before what it's done with: code, a table, a place drawn from its names or a computer's own screen, which
 * needs the wider side. A phone's screen stands before its words.
 */
internal val LessonStep.isWordsFirst: Boolean
    get() {
        val said = (content as? StepContent.Explanation)?.content ?: return false
        return image?.let { it.shownRatio(said) > 1f } ?: (said.place != null || figures != null)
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
    sort: @Composable () -> Unit,
    link: @Composable () -> Unit,
) {
    when (val content = step.content) {
        is StepContent.Explanation -> {
            Explained(step, content.content, part, view, onPress, link)
        }

        is StepContent.Fact -> {
            val image = step.image
            when {
                image != null -> PicturedLine(image, null, content.content.text, part, view, isWordsFirst = false, onPress, link)
                part.hasFirst -> Lined(content.content.text) { LessonStepVisual(content.content.visual, isPlain = true) }
            }
        }

        is StepContent.Guess -> {
            Guessed(step, content.content, part, pick, showsAnswer, onPick)
        }

        is StepContent.Activity if step.isSort -> {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                if (part.hasFirst) QuestionText(content.frame.prompt)
                if (part.hasSecond) sort()
            }
        }

        else -> {
            if (part.hasFirst) UnsupportedStepView()
        }
    }
}

@Composable
private fun Explained(
    step: LessonStep,
    content: ExplanationStepContent,
    part: CompanyStepPart,
    view: CompanyStepView,
    onPress: () -> Unit,
    link: @Composable () -> Unit,
) {
    val image = step.image
    val figures = remember(step) { step.figures }
    val compare = content.compare
    val place = content.place
    when {
        image != null -> {
            PicturedLine(image, content, content.text, part, view, step.isWordsFirst, onPress, link)
        }

        place != null -> {
            PlacedLine(place, content.text, part, view, link)
        }

        figures != null && part != CompanyStepPart.Whole -> {
            if (part.hasFirst) {
                Linked(link) {
                    Line(figures.words)
                    if (figures.after.isNotEmpty()) Line(figures.after)
                }
            } else {
                Line(figures.figures)
            }
        }

        part.hasFirst && (content.visual != null || compare != null) -> {
            Lined(content.text) {
                LessonStepVisual(content.visual, isPlain = true)
                compare?.let { WaysCompared(it) }
                link()
            }
        }

        part.hasFirst -> {
            Linked(link) { Line(content.text) }
        }
    }
}

@Composable
private fun Linked(
    link: @Composable () -> Unit,
    isCentered: Boolean = false,
    content: @Composable () -> Unit,
) = Column(
    verticalArrangement = Arrangement.spacedBy(20.dp),
    horizontalAlignment = if (isCentered) Alignment.CenterHorizontally else Alignment.Start,
) {
    content()
    link()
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
) = RichText(text, modifier, style = MaterialTheme.zoonkType.lessonText.copy(textAlign = textAlign), canCopy = true)

/** The picture takes the room its line leaves: a phone's whole screen has to stay readable. */
@Composable
private fun PicturedLine(
    image: StepImage,
    content: ExplanationStepContent?,
    line: String,
    part: CompanyStepPart,
    view: CompanyStepView,
    isWordsFirst: Boolean,
    onPress: () -> Unit,
    link: @Composable () -> Unit,
) {
    val picture = @Composable { ProductPicture(image, content, onPress) }
    when {
        part != CompanyStepPart.Whole && part.hasFirst == isWordsFirst -> {
            Linked(link) { Line(line) }
        }

        part != CompanyStepPart.Whole -> {
            Box(Modifier.fillMaxWidth().wrapContentWidth().heightIn(max = view.room.coerceAtLeast(SMALLEST_PICTURE))) { picture() }
        }

        else -> {
            // A phone's screenshot is narrower than a tablet's column, so its line stands under it.
            val align = if (view.isWide) TextAlign.Center else TextAlign.Start
            Layout(
                contents = listOf(picture, { Linked(link, isCentered = view.isWide) { Line(line, textAlign = align) } }),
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

/** A place drawn from its names stands where a picture does, as tall as what it says needs. */
@Composable
private fun PlacedLine(
    place: PlayableLibraryStepExplanationContentPlace,
    line: String,
    part: CompanyStepPart,
    view: CompanyStepView,
    link: @Composable () -> Unit,
) {
    val isCentered = view.isWide && part == CompanyStepPart.Whole
    Column(
        Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(LINE_GAP),
        horizontalAlignment = if (isCentered) Alignment.CenterHorizontally else Alignment.Start,
    ) {
        if (part.hasSecond) ProductPlace(place, isWide = view.isWide, room = view.room)
        if (part.hasFirst) {
            Linked(link, isCentered) { Line(line, textAlign = if (isCentered) TextAlign.Center else TextAlign.Start) }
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
    if (part.hasFirst) {
        step.image?.let { image ->
            Box(Modifier.align(Alignment.CenterHorizontally).heightIn(max = GUESS_PICTURE)) { ProductPicture(image, null, onPress = {}) }
        }
        LessonStepVisual(guess.visual, isPlain = true)
        QuestionText(guess.question)
    }
    if (part.hasSecond) GuessOptions(step, guess, pick, isChecked = showsAnswer, locked = showsAnswer, onPick)
}

private val GUESS_PICTURE = 280.dp
