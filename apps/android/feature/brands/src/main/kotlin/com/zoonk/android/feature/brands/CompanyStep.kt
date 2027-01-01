package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.ExplanationStepContent
import com.zoonk.android.feature.player.model.GuessHook
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.feature.player.steps.GuessOptions
import com.zoonk.android.feature.player.steps.LessonStepVisual
import com.zoonk.android.feature.player.steps.PictureVideo
import com.zoonk.android.feature.player.steps.ProductPicture
import com.zoonk.android.feature.player.steps.QuestionText
import com.zoonk.android.feature.player.steps.UnsupportedStepView
import com.zoonk.android.feature.player.steps.WaysCompared
import com.zoonk.android.feature.player.steps.isSort
import com.zoonk.android.feature.player.steps.shownRatio
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.WordsAndFigures
import com.zoonk.android.ui.richtext.plainText
import com.zoonk.android.ui.richtext.splitAtFigures
import com.zoonk.android.ui.theme.ProvideLargerFigures
import com.zoonk.android.ui.theme.balanced
import com.zoonk.android.ui.theme.zoonkType

/** What of a screen a page has: all of it, or one side of where two pages meet. */
internal enum class CompanyStepPart(
    val hasFirst: Boolean,
    val hasSecond: Boolean,
) {
    Whole(hasFirst = true, hasSecond = true),

    First(hasFirst = true, hasSecond = false),

    Second(hasFirst = false, hasSecond = true),
}

/** An explanation with nothing to show but its words. */
private val LessonStep.words: ExplanationStepContent?
    get() =
        (content as? StepContent.Explanation)
            ?.content
            ?.takeIf { image == null && it.visual == null && it.compare == null }

/** The code and tables a screen's words are about. */
private val LessonStep.figures: WordsAndFigures? get() = words?.let { splitAtFigures(it.text) }

/** More than stands under its words, so a wide screen sets it beside them. */
internal val LessonStep.hasLongFigures: Boolean get() = figures?.isBrief == false

/** One line, said large in the middle of the room, with at most a little code under it (main's `isSaid`). */
internal val LessonStep.isSaid: Boolean get() = words != null && !hasLongFigures

/**
 * What to do stands before what it's done with: code, a table or a computer's own screen, which needs the wider side. A phone's
 * screen stands before its words.
 */
internal val LessonStep.isWordsFirst: Boolean
    get() {
        val shown = (content as? StepContent.Explanation)?.content ?: return false
        return image?.let { it.shownRatio(shown) > 1f } ?: hasLongFigures
    }

/** What a screen says, without the code or the table under it (main's `getScreenWords`). */
internal val LessonStep.saidFirst: String
    get() =
        when (val content = content) {
            is StepContent.Activity -> plainText(content.frame.prompt)
            is StepContent.Explanation -> plainText(splitAtFigures(content.content.text)?.words ?: content.content.text)
            is StepContent.Fact -> plainText(content.content.text)
            is StepContent.Guess -> plainText(content.content.question)
            else -> ""
        }

internal class CompanyStepView(
    val room: Dp,
    val isWide: Boolean,
    /** A tablet's page, which has room for larger words. */
    val isLarge: Boolean,
    /** What's over the first screen's line. */
    val opening: LessonOpening? = null,
    /** What plays over this screen's picture. */
    val video: PictureVideo? = null,
    /** Among the lesson's other screens, where no line stands out from the rest. */
    val isReading: Boolean = false,
)

@Composable
internal fun CompanyStep(
    step: LessonStep,
    part: CompanyStepPart,
    view: CompanyStepView,
    pick: String?,
    showsAnswer: Boolean,
    onPick: (String?) -> Unit,
    onPress: (() -> Unit)?,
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
                part.hasFirst -> Lined(content.content.text, view.opening) { LessonStepVisual(content.content.visual, isPlain = true) }
            }
        }

        is StepContent.Guess -> {
            Guessed(step, content.content, part, view, pick, showsAnswer, onPick)
        }

        is StepContent.Activity if step.isSort -> {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                if (part.hasFirst) Titled(view.opening) { QuestionText(content.frame.prompt) }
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
    onPress: (() -> Unit)?,
    link: @Composable () -> Unit,
) {
    val image = step.image
    val figures = remember(step) { step.figures }
    val compare = content.compare
    when {
        image != null -> {
            PicturedLine(image, content, content.text, part, view, step.isWordsFirst, onPress, link)
        }

        step.isSaid -> {
            SaidLine(content, figures, part, view, link)
        }

        figures != null -> {
            FiguredLine(figures, part, view, link)
        }

        part.hasFirst -> {
            Lined(content.text, view.opening) {
                LessonStepVisual(content.visual, isPlain = true)
                compare?.let { WaysCompared(it) }
                link()
            }
        }
    }
}

@Composable
private fun Titled(
    opening: LessonOpening?,
    alignment: Alignment.Horizontal = Alignment.Start,
    gap: Dp = 6.dp,
    line: @Composable () -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(gap), horizontalAlignment = alignment) {
    opening?.let { OpeningLine(it, if (alignment == Alignment.Start) TextAlign.Start else TextAlign.Center) }
    line()
}

/** What a lesson is called, and the course it's in, which its name leads to: people also come to the lesson first. */
internal class LessonOpening(
    val lesson: String,
    val course: String?,
    val onCourse: () -> Unit,
)

@Composable
private fun OpeningLine(
    opening: LessonOpening,
    textAlign: TextAlign,
) {
    val color = MaterialTheme.colorScheme.onSurfaceVariant
    val style = MaterialTheme.typography.bodyLarge.copy(textAlign = textAlign)

    // TalkBack said the lesson's name as the screen opened.
    if (opening.course == null) {
        Text(opening.lesson, Modifier.clearAndSetSemantics {}, color, style = style)
        return
    }

    val onCourse by rememberUpdatedState(opening.onCourse)
    val line =
        remember(opening.course, opening.lesson) {
            buildAnnotatedString {
                withLink(LinkAnnotation.Clickable(COURSE) { onCourse() }) { append(opening.course) }
                append(' ')
                appendInlineContent(CHEVRON, ">")
                append(' ')
                append(opening.lesson)
            }
        }
    val chevron =
        InlineTextContent(Placeholder(1.em, 1.em, PlaceholderVerticalAlign.TextCenter)) {
            Icon(painterResource(R.drawable.ic_chevron_right), contentDescription = null, Modifier.fillMaxSize(), tint = color)
        }
    LinkText(line, color = color, style = style, inlineContent = mapOf(CHEVRON to chevron))
}

private const val COURSE = "course"
private const val CHEVRON = "chevron"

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
    opening: LessonOpening?,
    content: @Composable () -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
    Titled(opening) { QuestionText(line) }
    content()
}

@Composable
private fun Line(
    text: String,
    isLarge: Boolean = false,
    textAlign: TextAlign = TextAlign.Start,
) {
    val style = MaterialTheme.zoonkType.lessonText.copy(textAlign = textAlign)
    val sized = if (isLarge) style.copy(fontSize = 24.sp, lineHeight = 33.sp) else style.copy(fontSize = 20.sp, lineHeight = 27.5.sp)
    RichText(text, style = sized, canCopy = true)
}

/** Words alone, or over a little code. */
@Composable
private fun SaidLine(
    content: ExplanationStepContent,
    figures: WordsAndFigures?,
    part: CompanyStepPart,
    view: CompanyStepView,
    link: @Composable () -> Unit,
) {
    val line = figures?.words ?: content.text
    val gap =
        when {
            view.isReading -> 20.dp
            view.isLarge -> 36.dp
            else -> 28.dp
        }
    Column(verticalArrangement = Arrangement.spacedBy(gap)) {
        if (part.hasFirst) {
            Titled(view.opening, gap = if (view.isLarge) 16.dp else 12.dp) {
                if (view.isReading) Line(line) else LargeLine(line, view.isLarge)
            }
        }
        if (part.hasSecond) {
            figures?.let { RichText(it.figures, Modifier.fillMaxWidth(), canCopy = true) }
        }
        if (part.hasFirst) {
            figures?.let { Why(it.after) }
            link()
        }
    }
}

/** Why it's so, which is quieter than what to do. */
@Composable
private fun Why(
    text: String,
    isLarge: Boolean = false,
) {
    if (text.isEmpty()) return
    val style = MaterialTheme.zoonkType.lessonText.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    RichText(text, style = if (isLarge) style else style.copy(fontSize = 16.sp, lineHeight = 26.sp))
}

@Composable
private fun LargeLine(
    text: String,
    isLarge: Boolean,
) {
    val style =
        MaterialTheme.zoonkType.lessonText
            .copy(letterSpacing = (-0.025).em)
            .balanced()
    val sized = if (isLarge) style.copy(fontSize = 36.sp, lineHeight = 45.sp) else style.copy(fontSize = 26.sp, lineHeight = 32.5.sp)
    RichText(text, style = sized)
}

/** What to do, then its code or table, then why, which is quieter. */
@Composable
private fun FiguredLine(
    figures: WordsAndFigures,
    part: CompanyStepPart,
    view: CompanyStepView,
    link: @Composable () -> Unit,
) {
    val isBeside = part != CompanyStepPart.Whole
    val isLarge = isBeside && view.isLarge
    Linked(link = { if (part.hasFirst) link() }) {
        if (part.hasFirst) {
            Titled(view.opening) { Line(figures.words, isLarge = isLarge) }
        }
        if (part.hasSecond) {
            val shown = @Composable { RichText(figures.figures, Modifier.fillMaxWidth(), canCopy = true) }
            if (isLarge) ProvideLargerFigures(shown) else shown()
        }
        if (part.hasFirst) Why(figures.after, isLarge)
    }
}

/** The picture takes the room its line leaves: a phone's whole screen has to stay readable. */
@Composable
private fun PicturedLine(
    image: StepImage,
    content: ExplanationStepContent?,
    line: String,
    part: CompanyStepPart,
    view: CompanyStepView,
    isWordsFirst: Boolean,
    onPress: (() -> Unit)?,
    link: @Composable () -> Unit,
) {
    val picture = @Composable { ProductPicture(image, content, onPress, video = view.video) }
    when {
        view.isReading -> {
            Linked(link) {
                Box(Modifier.widthIn(max = READ_PICTURE).heightIn(max = view.room)) { picture() }
                Line(line)
            }
        }

        part != CompanyStepPart.Whole && part.hasFirst == isWordsFirst -> {
            Linked(link) { Titled(view.opening) { Line(line, isLarge = view.isLarge) } }
        }

        part != CompanyStepPart.Whole -> {
            Box(Modifier.fillMaxWidth().wrapContentWidth().heightIn(max = view.room.coerceAtLeast(SMALLEST_PICTURE))) { picture() }
        }

        else -> {
            // A phone's screenshot is narrower than a tablet's column, so its line stands under it.
            val align = if (view.isWide) TextAlign.Center else TextAlign.Start
            Layout(
                contents =
                    listOf(picture, {
                        Linked(link, isCentered = view.isWide) {
                            Titled(
                                view.opening,
                                if (view.isWide) Alignment.CenterHorizontally else Alignment.Start,
                            ) { Line(line, textAlign = align) }
                        }
                    }),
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

/** As wide as it needs to be to find something in it, among the lesson's other screens. */
private val READ_PICTURE = 384.dp

@Composable
private fun Guessed(
    step: LessonStep,
    guess: GuessHook,
    part: CompanyStepPart,
    view: CompanyStepView,
    pick: String?,
    showsAnswer: Boolean,
    onPick: (String?) -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    if (part.hasFirst) {
        step.image?.let { image ->
            Box(Modifier.align(Alignment.CenterHorizontally).heightIn(max = GUESS_PICTURE)) { ProductPicture(image, null, onPress = null) }
        }
        LessonStepVisual(guess.visual, isPlain = true)
        Titled(view.opening) { QuestionText(guess.question) }
    }
    if (part.hasSecond) GuessOptions(step, guess, pick, isChecked = showsAnswer, locked = showsAnswer, onPick)
}

private val GUESS_PICTURE = 280.dp
