package com.zoonk.android.ui.code

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.MutableIntState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.addOutline
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextIndent
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.zIndex
import com.zoonk.android.R
import com.zoonk.android.ui.components.CodeLastLineEnd
import com.zoonk.android.ui.components.CodeWords
import com.zoonk.android.ui.components.arrowKeyScroll
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.focusRing
import com.zoonk.android.ui.richtext.lineSpans
import com.zoonk.android.ui.theme.LocalMoreContrast
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import kotlin.math.max

enum class CodeLineTone { Plain, Current, Editable, Error }

/** Where code sits: flush in an activity's card, or on its own muted panel in text (main's `CodeFrame` variants). */
enum class CodeFrameVariant { Inset, Panel }

private const val TAB_SIZE = 4

/** With no line numbers to mark a wrapped line's extra rows, they start a little further in. */
private const val CONTINUATION_INDENT = 2

/** A phone's column wraps a program's lines; a wider one keeps their shape and scrolls (main's `@lg` container width). */
private val WRAPS_BELOW = 512.dp

/** Half the room between a line's number and its code; the other half pads the line's tone. */
private val NUMBER_GAP = 6.dp
private val CURRENT_MARK = 3.dp
private val PANEL_PADDING = 12.dp
private val PANEL_PADDING_Y = 6.dp
private const val TONE_ALPHA = 0.12f
private const val EDGE_ALPHA = 0.4f

/** Main's continuation arrow is 0.75em wide. */
private const val ARROW_SIZE = 0.75f

/** Zero width: where a wrapped line may split, invisible while it fits. */
private const val BREAK_POINT = '\u200B'

/**
 * Geist Mono has no glyph for [BREAK_POINT], so Android draws it in a fallback font, and keeps a `.`
 * or `,` right after it in that font, narrower than a column. Set in the system font, it ends the
 * mono run, and the character after it starts one of its own.
 */
private val BREAK_POINT_STYLE = SpanStyle(fontFamily = FontFamily.Default)
private const val OPENERS = "([{,"
private const val CLOSERS = ")]}"

/** Plain code takes the ink around it: [CodeFrame]'s `onSurface`, or an answer option's. */
@Immutable
data class CodeColors(
    val keyword: Color,
    val builtin: Color,
    val literal: Color,
    val comment: Color,
) {
    fun style(kind: CodeTokenKind): SpanStyle =
        when (kind) {
            CodeTokenKind.Builtin -> SpanStyle(color = builtin)
            CodeTokenKind.Comment -> SpanStyle(color = comment, fontStyle = FontStyle.Italic)
            CodeTokenKind.Keyword -> SpanStyle(color = keyword)
            CodeTokenKind.Number, CodeTokenKind.String -> SpanStyle(color = literal)
            CodeTokenKind.Plain -> SpanStyle()
        }
}

/** Main's token colors: the visualization hues' word shades, readable on any of the app's grounds. */
@Composable
fun codeColors(): CodeColors =
    CodeColors(
        keyword = MaterialTheme.zoonk.vizAccentText,
        builtin = MaterialTheme.zoonk.vizSecondaryText,
        literal = MaterialTheme.zoonk.vizHighlightText,
        comment = MaterialTheme.colorScheme.onSurfaceVariant,
    )

/**
 * Where a wrapped line of code reads best when it splits (main's `code-breaks`): before a `.`, after
 * an opening bracket or a comma, never inside an empty pair (`()`).
 */
internal fun breaksBetween(
    before: Char,
    after: Char,
): Boolean = after == '.' || (before in OPENERS && after !in CLOSERS)

private fun AnnotatedString.Builder.appendBreakPoint() {
    withStyle(BREAK_POINT_STYLE) { append(BREAK_POINT) }
}

/**
 * A word of inline code this short fits on a line of the narrowest column, larger text included, so
 * it moves to the next line whole; only a longer one splits at its break points (main's
 * `withWordBreakPoints`).
 */
private const val WHOLE_WORD_LENGTH = 20

private val WORDS = Regex("\\s+|\\S+")

/** [text] with break points only in a word too long to fit on a line, for inline code in a sentence. */
fun withBreakPoints(text: String): AnnotatedString =
    buildAnnotatedString {
        if (text.length <= 24) {
            append(text.replace(' ', '\u00a0'))
            return@buildAnnotatedString
        }
        WORDS.findAll(text).forEach { match ->
            val word = match.value
            word.forEachIndexed { index, char ->
                if (index > 0 && word.length > WHOLE_WORD_LENGTH && breaksBetween(word[index - 1], char)) appendBreakPoint()
                append(char)
            }
        }
    }

/**
 * A line's colored runs, its tabs set to [TAB_SIZE] columns, with [withBreakPoints]'s break points
 * between and inside plain runs, never inside a string or a comment. A [field]'s text keeps every
 * character as typed, so its cursor maps one to one and it wraps where the field does.
 */
fun styledCodeLine(
    tokens: List<CodeToken>,
    colors: CodeColors,
    field: Boolean = false,
): AnnotatedString =
    buildAnnotatedString {
        var column = 0
        var previous: Char? = null
        var leading = true

        tokens.forEach { token ->
            if (token.inGap) pushStringAnnotation(CODE_GAP, "")
            withStyle(colors.style(token.kind)) {
                token.text.forEachIndexed { index, char ->
                    val splittable = index == 0 || token.kind == CodeTokenKind.Plain
                    if (!field && splittable && previous?.let { breaksBetween(it, char) } == true) appendBreakPoint()

                    leading = leading && (char == ' ' || char == '\t')
                    // Main's `gluedIndent`: a read line never wraps between its indentation and its code.
                    val space = if (leading && !field) NO_BREAK_SPACE else ' '
                    if (char == '\t' && !field) {
                        val spaces = TAB_SIZE - column % TAB_SIZE
                        append(space.toString().repeat(spaces))
                        column += spaces
                    } else {
                        append(if (char == ' ') space else char)
                        column++
                    }

                    previous = char
                }
            }
            if (token.inGap) pop()
        }
    }

/** Joins a line's indentation to its code, so a wrapped line's first row is never its indentation alone. */
const val NO_BREAK_SPACE = '\u00A0'

/** Main's `gluedIndent`: [text] with its leading spaces as [NO_BREAK_SPACE]s, one for one, as a field shows it. */
fun gluedIndent(text: String): String {
    val leading = text.takeWhile { it == ' ' || it == '\t' }
    return leading.replace(' ', NO_BREAK_SPACE) + text.substring(leading.length)
}

internal fun indentOf(tokens: List<CodeToken>): Int = codeIndent(codeLineText(tokens))

fun codeIndent(text: String): Int =
    text.takeWhile { it == ' ' || it == '\t' }.fold(0) { column, char ->
        if (char == '\t') column + TAB_SIZE - column % TAB_SIZE else column + 1
    }

/**
 * One column of code at [style], so a wrapped line's rows can start at its indentation. In ems, so
 * it grows with the text: Android scales large sizes in sp less than the font at a big font scale.
 */
@Composable
fun codeColumnWidth(style: TextStyle): TextUnit {
    val measurer = rememberTextMeasurer(cacheSize = 1)
    val density = LocalDensity.current
    return remember(style, measurer, density) {
        val width =
            measurer
                .measure("0".repeat(COLUMN_SAMPLE), style, softWrap = false)
                .size.width
                .toFloat() / COLUMN_SAMPLE
        (width / with(density) { style.fontSize.toPx() }).em
    }
}

private const val COLUMN_SAMPLE = 20

/** The deepest line keeps this many columns for its code (main's `CODE_ROOM`)… */
private const val CODE_ROOM = 10

/** …unless its indentation would then take less than this share of the width. */
private const val MIN_INDENT_SHARE = 1f / 3

/**
 * How wide one column of indentation is drawn, in px, for code whose deepest line is [deepest] columns in, on lines [width]
 * px wide with [column] px characters (main's `indentStep`): a character's width, narrowed only when the deepest line would
 * leave less than [CODE_ROOM] columns for its code (large text on a phone), so every level keeps its own depth and a short
 * word never splits.
 */
fun indentStep(
    width: Float,
    deepest: Int,
    column: Float,
): Float {
    if (width <= 0f || deepest <= 0) return column
    val room = maxOf(width - CODE_ROOM * column, width * MIN_INDENT_SHARE)
    return minOf(column, room / deepest)
}

@Stable
class WrapHang internal constructor() {
    private var width by mutableIntStateOf(0)

    val measure: Modifier =
        Modifier.layout { measurable, constraints ->
            if (constraints.hasBoundedWidth) width = constraints.maxWidth
            val placeable = measurable.measure(constraints)
            layout(placeable.width, placeable.height) { placeable.place(0, 0) }
        }

    fun indent(
        indent: Int,
        deepest: Int,
        column: TextUnit,
        fontSize: Float,
    ): DrawnIndent {
        val columnPx = column.value * fontSize
        val step = indentStep(width.toFloat(), maxOf(deepest, indent), columnPx)
        return DrawnIndent(
            spaces = indent,
            spaceSpacing = ((step - columnPx) / fontSize).em,
            rows = ((indent * step + CONTINUATION_INDENT * columnPx) / fontSize).em,
        )
    }
}

@Composable
fun rememberWrapHang(): WrapHang = remember { WrapHang() }

@Immutable
data class DrawnIndent(
    val spaces: Int,
    val spaceSpacing: TextUnit,
    val rows: TextUnit,
) {
    val spacing: SpanStyle? get() = if (spaces > 0 && spaceSpacing.value < 0f) SpanStyle(letterSpacing = spaceSpacing) else null

    fun on(text: AnnotatedString): AnnotatedString {
        val style = spacing ?: return text
        return buildAnnotatedString {
            append(text)
            addStyle(style, 0, minOf(spaces, text.length))
        }
    }

    companion object {
        val None = DrawnIndent(0, 0.em, 0.em)
    }
}

fun TextStyle.hanging(indent: DrawnIndent): TextStyle =
    if (indent.rows.value > 0f) copy(textIndent = TextIndent(restLine = indent.rows)) else this

/**
 * Main's continuation arrows: one for each extra row [rows] wrapped, in [ink], [left] px from the
 * text's start for a font of `em` px. By default they sit under the line's number, as a listing's do.
 */
fun Modifier.wrapMarks(
    arrow: Painter,
    ink: Color,
    rows: () -> TextLayoutResult?,
    gap: Dp = NUMBER_GAP * 2,
    left: Density.(em: Float) -> Float = { em -> -gap.toPx() - em * ARROW_SIZE },
): Modifier =
    drawBehind {
        val layout = rows() ?: return@drawBehind
        val em =
            layout.layoutInput.style.fontSize
                .toPx()
        val size = em * ARROW_SIZE
        val x = left(em)
        for (row in 1 until layout.lineCount) {
            val start = layout.getLineStart(row)
            if (start == 0 || layout.layoutInput.text[start - 1] == '\n') continue
            val top = layout.getLineTop(row) + (layout.getLineBottom(row) - layout.getLineTop(row) - size) / 2
            translate(left = x, top = top) {
                with(arrow) { draw(Size(size, size), colorFilter = ColorFilter.tint(ink)) }
            }
        }
    }

/**
 * A code line's text. Wrapped, each extra row starts at the line's own indentation plus two
 * columns (an editor's "same indent"), held to a third of the line's width ([WrapHang]), and an
 * arrow marks each one: under the line's number (main's `CodeLine`), or for a [snippet], where the
 * row hangs in, at the line's own indentation (main's `CodeSnippet`). A listing measures [column]
 * once for all its lines.
 */
@Composable
fun CodeLineText(
    tokens: List<CodeToken>,
    wraps: Boolean,
    modifier: Modifier = Modifier,
    style: TextStyle = MaterialTheme.zoonkType.code,
    gap: CodeGapLook? = null,
    snippet: Boolean = false,
    column: TextUnit = codeColumnWidth(style),
    deepest: Int = 0,
) {
    val indent = remember(tokens) { indentOf(tokens) }
    val colors = codeColors()
    val styled = remember(tokens, colors) { styledCodeLine(tokens, colors) }
    val wrapHang = rememberWrapHang()
    val fontSize = with(LocalDensity.current) { style.fontSize.toPx() }
    val drawn = if (wraps) wrapHang.indent(indent, deepest, column, fontSize) else DrawnIndent.None
    val text = remember(styled, drawn) { drawn.on(styled) }
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val arrow = painterResource(R.drawable.ic_corner_down_right)
    val ink = MaterialTheme.colorScheme.onSurfaceVariant

    Text(
        text = text,
        modifier =
            modifier.codeGap(text, gap) { layout }.then(
                if (wraps) {
                    val marks =
                        if (snippet) {
                            Modifier.wrapMarks(arrow, ink, { layout }) { em ->
                                maxOf(
                                    0f,
                                    (drawn.rows.value - CONTINUATION_INDENT * column.value) * em,
                                )
                            }
                        } else {
                            Modifier.wrapMarks(arrow, ink, { layout })
                        }
                    wrapHang.measure.then(marks)
                } else {
                    Modifier
                },
            ),
        style = style.hanging(drawn),
        softWrap = wraps,
        onTextLayout = { layout = it },
    )
}

/**
 * Main's `EDITABLE_CODE_CLASS`: code the learner can change sits on the page's ground in an accent outline, which turns
 * into the focus ring while they type in it.
 */
@Composable
fun Modifier.editableCode(
    focused: Boolean = false,
    shape: Shape = RoundedCornerShape(ZoonkRadius.md),
    highlighted: Boolean = false,
): Modifier {
    val colors = MaterialTheme.colorScheme
    val edge = if (LocalMoreContrast.current) 1f else EDGE_ALPHA
    val line = if (focused) colors.primary else MaterialTheme.zoonk.vizAccent.copy(alpha = edge)
    val ground = if (highlighted) codeFocus(shape) else background(colors.surface, shape)
    return ground.border(if (focused) 2.dp else 1.dp, line, shape)
}

/**
 * Main's `CODE_FOCUS_CLASS`: the amber "look here" mark, a soft fill with a bar at its start, inside [shape]. A traced line
 * running now wears it, and so does the place a hint is about, inside an editable line's outline.
 */
@Composable
private fun Modifier.codeFocus(shape: Shape): Modifier {
    val highlight = MaterialTheme.zoonk.vizHighlight
    return background(MaterialTheme.zoonk.vizHighlightSoft, shape).drawWithCache {
        val outline = Path().apply { addOutline(shape.createOutline(size, layoutDirection, this@drawWithCache)) }
        onDrawBehind { clipPath(outline) { drawRect(highlight, size = Size(CURRENT_MARK.toPx(), size.height)) } }
    }
}

/** The part of a line the learner fills: its ground once something is in it, and the line under it. */
@Immutable
data class CodeGapLook(
    val fill: Color,
    val line: Color,
)

private const val CODE_GAP = "gap"
private val GAP_LINE = 2.dp
private val GAP_ROOM = 2.dp

private fun Modifier.codeGap(
    text: AnnotatedString,
    look: CodeGapLook?,
    layout: () -> TextLayoutResult?,
): Modifier =
    if (look == null) {
        this
    } else {
        drawBehind {
            val shown = layout() ?: return@drawBehind
            val parts = text.getStringAnnotations(CODE_GAP, 0, text.length)
            if (parts.isEmpty()) return@drawBehind
            // A gap that moves whole to the next line leaves only its break point, with no width, on this one.
            shown.lineSpans(parts.minOf { it.start }, parts.maxOf { it.end }).filter { it.right > it.left }.forEach { span ->
                val line = shown.getLineForOffset(span.start)
                val top = shown.getLineTop(line)
                val bottom = shown.getLineBottom(line)
                val radius = CornerRadius(ZoonkRadius.sm.toPx())
                val left = span.left - GAP_ROOM.toPx()
                val right = span.right + GAP_ROOM.toPx()
                val fill = Path().apply { addRoundRect(RoundRect(Rect(left, top, right, bottom), topLeft = radius, topRight = radius)) }
                drawPath(fill, look.fill)
                val y = bottom - GAP_LINE.toPx() / 2
                drawLine(look.line, Offset(left, y), Offset(right, y), strokeWidth = GAP_LINE.toPx())
            }
        }
    }

/** What a [CodeFrame] that scrolls gives its lines: its scroll, the ground under its numbers, and where they end. */
private class CodeScroll(
    val state: ScrollState,
    val surface: Color,
    val gutter: MutableIntState,
)

private val LocalCodeScroll = staticCompositionLocalOf<CodeScroll?> { null }

/**
 * A line of code after its number; the number keeps its width across a listing ([digits]), stays
 * clear of the line's [tone], which starts after it, and stays put while the code scrolls under it.
 * TalkBack says [spoken] for the line (`rememberSpokenCode`), in place of its code, or skips the
 * number of a line of fields, which label themselves. A [highlighted] line wears the [codeFocus] mark, inside an editable
 * line's outline.
 */
@Composable
fun CodeLine(
    number: Int,
    digits: Int,
    modifier: Modifier = Modifier,
    tone: CodeLineTone = CodeLineTone.Plain,
    focused: Boolean = false,
    highlighted: Boolean = false,
    state: String? = null,
    spoken: String? = null,
    style: TextStyle = MaterialTheme.zoonkType.code,
    content: @Composable RowScope.() -> Unit,
) {
    val scroll = LocalCodeScroll.current
    val colors = MaterialTheme.colorScheme
    val shape =
        if (tone == CodeLineTone.Current) {
            RoundedCornerShape(topEnd = ZoonkRadius.md, bottomEnd = ZoonkRadius.md)
        } else {
            RoundedCornerShape(ZoonkRadius.md)
        }
    val toned =
        when (tone) {
            CodeLineTone.Plain -> {
                if (highlighted) Modifier.codeFocus(shape) else Modifier
            }

            CodeLineTone.Current -> {
                Modifier.codeFocus(shape)
            }

            CodeLineTone.Editable -> {
                Modifier.editableCode(focused, shape, highlighted)
            }

            CodeLineTone.Error -> {
                Modifier.background(MaterialTheme.zoonk.destructive.copy(alpha = TONE_ALPHA), shape)
            }
        }

    Row(
        modifier
            .fillMaxWidth()
            .then(
                when {
                    spoken != null -> {
                        Modifier.clearAndSetSemantics {
                            text = AnnotatedString(spoken)
                            state?.let { stateDescription = it }
                        }
                    }

                    state != null -> {
                        Modifier.semantics { stateDescription = state }
                    }

                    else -> {
                        Modifier
                    }
                },
            ),
    ) {
        Text(
            number.toString().padStart(digits),
            Modifier
                .alignByBaseline()
                .zIndex(1f)
                .then(
                    if (scroll == null) {
                        Modifier
                    } else {
                        Modifier
                            .onPlaced { scroll.gutter.intValue = it.size.width }
                            .graphicsLayer { translationX = scroll.state.value.toFloat() }
                            .background(scroll.surface)
                    },
                ).padding(end = NUMBER_GAP)
                .clearAndSetSemantics {},
            color = colors.onSurfaceVariant,
            style = style,
            softWrap = false,
        )
        Row(
            Modifier
                .alignByBaseline()
                .weight(1f)
                .then(toned)
                .padding(start = NUMBER_GAP, end = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            content = content,
        )
    }
}

/**
 * Lines of code under one sideways scroller. In a narrow frame the lines wrap; in a wider one they
 * keep their shape and the code scrolls under its line numbers, by touch and by the arrow keys,
 * Home and End, taking keyboard focus while there's more to see. [wraps] decides it instead, as for
 * code with fields in it. For TalkBack it's one stop that says its [label] and then each line's
 * reading, or, with [stopPerLine], one stop per line, for a line the learner edits or one marked as
 * the current step. Code that [holdsFields] lets them take focus instead, as main's scroller does when
 * something inside it can, so the frame never rings itself. Code reads left to right in every language.
 */
@Composable
fun CodeFrame(
    label: String,
    modifier: Modifier = Modifier,
    variant: CodeFrameVariant = CodeFrameVariant.Inset,
    wraps: Boolean? = null,
    stopPerLine: Boolean = false,
    holdsFields: Boolean = false,
    content: @Composable ColumnScope.(wraps: Boolean) -> Unit,
) {
    val panel = variant == CodeFrameVariant.Panel
    val shape = RoundedCornerShape(if (panel) ZoonkRadius.xl else ZoonkRadius.md)
    val scroll = rememberScrollState()
    val gutter = remember { mutableIntStateOf(0) }
    val surface = if (panel) MaterialTheme.colorScheme.surfaceContainerHigh else MaterialTheme.colorScheme.surface
    var focused by remember { mutableStateOf(false) }

    ProvideLayoutDirection(LayoutDirection.Ltr) {
        BoxWithConstraints(
            modifier
                .fillMaxWidth()
                .semantics(
                    mergeDescendants = !stopPerLine,
                ) { if (stopPerLine) contentDescription = label else text = AnnotatedString(label) }
                .clip(shape)
                .then(if (panel) Modifier.background(MaterialTheme.colorScheme.surfaceContainerHigh) else Modifier)
                .focusRing(focused, shape),
        ) {
            val wrapped = wraps ?: (maxWidth < WRAPS_BELOW)

            // The panel's start padding stays outside what scrolls, so the numbers stay put at its edge.
            val start = if (panel) PANEL_PADDING else 0.dp

            Column(
                (
                    if (wrapped) {
                        Modifier.fillMaxWidth()
                    } else {
                        Modifier
                            .padding(start = start)
                            .fadingHorizontalScroll(scroll) { gutter.intValue.toFloat() }
                            .then(if (holdsFields) Modifier else Modifier.arrowKeyScroll(scroll) { focused = it })
                            .widthIn(min = maxWidth - start)
                            .width(IntrinsicSize.Max)
                    }
                ).then(
                    when {
                        !panel -> Modifier
                        wrapped -> Modifier.padding(horizontal = PANEL_PADDING, vertical = PANEL_PADDING_Y)
                        else -> Modifier.padding(end = PANEL_PADDING, top = PANEL_PADDING_Y, bottom = PANEL_PADDING_Y)
                    },
                ),
                verticalArrangement = Arrangement.spacedBy(if (panel) 0.dp else 2.dp),
            ) {
                CompositionLocalProvider(
                    LocalContentColor provides MaterialTheme.colorScheme.onSurface,
                    LocalCodeScroll provides if (wrapped) null else CodeScroll(scroll, surface, gutter),
                ) { content(wrapped) }
            }
        }
    }
}

/** A program with its lines numbered (main's `CodeListing`). `language` is a fence's name for it, or null. */
@Composable
fun CodeListing(
    code: String,
    language: String?,
    label: String,
    modifier: Modifier = Modifier,
    variant: CodeFrameVariant = CodeFrameVariant.Inset,
    toneOf: (Int) -> CodeLineTone = { CodeLineTone.Plain },
    stateOf: (Int) -> String? = { null },
    stopPerLine: Boolean = false,
) {
    val lines = rememberHighlightedCode(code, language)
    val digits = lines.size.toString().length
    val column = codeColumnWidth(MaterialTheme.zoonkType.code)
    val spoken = rememberSpokenCode()
    val deepest = lines.maxOfOrNull(::indentOf) ?: 0

    CodeFrame(label, modifier, variant, stopPerLine = stopPerLine) { wraps ->
        lines.forEachIndexed { index, tokens ->
            val number = index + 1
            CodeLine(number, digits, tone = toneOf(number), state = stateOf(number), spoken = spoken.line(codeLineText(tokens), number)) {
                CodeLineText(tokens, wraps, Modifier.weight(1f, fill = wraps), column = column, deepest = deepest)
            }
        }
    }
}

@Composable
fun CodeBlock(
    code: String,
    language: String?,
    modifier: Modifier = Modifier,
) {
    if (isProgramOutputLanguage(language)) {
        ProgramOutput(
            code,
            modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(ZoonkRadius.xl))
                .padding(horizontal = PANEL_PADDING, vertical = PANEL_PADDING_Y),
        )
    } else {
        CodeListing(code, language, stringResource(R.string.richtext_code), modifier, CodeFrameVariant.Panel)
    }
}

/**
 * Code inside something the learner presses or reads in one line, such as an answer option (main's
 * `CodeSnippet`): no panel and no line numbers, every line wrapped, its extra rows indented after an
 * arrow, as a block marks them under its numbers. It says
 * where its last line ends, so an option's tag can end that line when it leaves room.
 */
@Composable
fun CodeSnippet(
    code: String,
    language: String?,
    modifier: Modifier = Modifier,
    maxLines: Int = Int.MAX_VALUE,
) {
    val lines = rememberHighlightedCode(code, language)
    val spoken = rememberSpokenCode()
    val snippet = modifier.fillMaxWidth().then(CodeWords).clearAndSetSemantics { text = AnnotatedString(spoken.snippet(code)) }

    ProvideLayoutDirection(LayoutDirection.Ltr) {
        if (maxLines != Int.MAX_VALUE) {
            val colors = codeColors()
            val preview =
                remember(lines, colors, maxLines) {
                    buildAnnotatedString {
                        lines.take(maxLines + 1).forEachIndexed { index, tokens ->
                            if (index > 0) append('\n')
                            append(styledCodeLine(tokens, colors))
                        }
                    }
                }
            Text(preview, snippet, style = MaterialTheme.zoonkType.code, maxLines = maxLines, overflow = TextOverflow.Ellipsis)
            return@ProvideLayoutDirection
        }

        val column = codeColumnWidth(MaterialTheme.zoonkType.code)
        val deepest = lines.maxOfOrNull(::indentOf) ?: 0
        Layout(
            content = {
                lines.forEach { tokens ->
                    CodeLineText(tokens, wraps = true, snippet = true, column = column, deepest = deepest)
                }
            },
            modifier = snippet,
        ) { measurables, constraints ->
            val rows = measurables.map { it.measure(constraints.copy(minWidth = 0, minHeight = 0)) }
            val lastLineEnd = measurables.lastOrNull()?.maxIntrinsicWidth(constraints.maxHeight) ?: 0
            val width = max(constraints.minWidth, rows.maxOfOrNull { it.width } ?: 0)
            layout(width, rows.sumOf { it.height }, mapOf(CodeLastLineEnd to lastLineEnd)) {
                var y = 0
                rows.forEach { row ->
                    row.placeRelative(0, y)
                    y += row.height
                }
            }
        }
    }
}
