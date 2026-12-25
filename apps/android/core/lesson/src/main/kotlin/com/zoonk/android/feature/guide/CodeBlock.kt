package com.zoonk.android.feature.guide

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.ui.code.CodeFrame
import com.zoonk.android.ui.code.CodeGapLook
import com.zoonk.android.ui.code.CodeLine
import com.zoonk.android.ui.code.CodeLineText
import com.zoonk.android.ui.code.CodeLineTone
import com.zoonk.android.ui.code.CodeScanner
import com.zoonk.android.ui.code.CodeToken
import com.zoonk.android.ui.code.CodeTokenKind
import com.zoonk.android.ui.code.codeColumnWidth
import com.zoonk.android.ui.code.codeIndent
import com.zoonk.android.ui.code.highlightCode
import com.zoonk.android.ui.code.rememberCodeScanner
import com.zoonk.android.ui.code.rememberSpokenCode
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.GuideCode
import com.zoonk.api.models.GuideCodeLine
import com.zoonk.api.models.GuidePartState
import com.zoonk.api.models.GuideValue

/** A program growing line by line, with the space the learner's part goes in. */
@Composable
internal fun CodeBlock(
    block: GuideCode,
    later: List<GuideCode>,
) {
    val scanner = rememberCodeScanner(block.language)
    val lone = block.lines.singleOrNull()
    val room = { index: Int ->
        later.maxOfOrNull {
            it.lines
                .getOrNull(index)
                ?.gap
                ?.text
                ?.length ?: 0
        } ?: 0
    }

    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp)) {
            block.label?.let {
                Text(
                    it,
                    Modifier.padding(bottom = 4.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
            if (lone == null) Program(block, room, scanner) else OneLine(lone, room(0), scanner)
            if (block.propertyValues.isNotEmpty()) Values(block.propertyValues)
        }
    }
}

/** The gap is as wide as the longest part that can go in it ([room], in characters), so the rest of the line holds still. */
private fun GuideCodeLine.tokens(
    scanner: CodeScanner,
    room: Int,
): List<CodeToken> {
    val colored = { code: String -> highlightCode(code, scanner).firstOrNull().orEmpty() }
    val gap = gap ?: return colored(text)
    val at = gap.at.toInt().coerceIn(0, text.length)
    val put = gap.text.orEmpty()
    val spare = maxOf(room, EMPTY_GAP) - put.length
    val filled = listOf(space(spare / 2)) + colored(put) + space(spare - spare / 2)
    return colored(text.take(at)) + filled.map { it.copy(inGap = true) } + colored(text.drop(at))
}

private fun space(characters: Int) = CodeToken(CodeTokenKind.Plain, NO_BREAK_SPACE.repeat(characters.coerceAtLeast(0)))

private val GuideCodeLine.spoken: String
    get() = gap?.let { text.take(it.at.toInt()) + (it.text ?: SPOKEN_GAP) + text.drop(it.at.toInt()) } ?: text

@Composable
private fun GuideCodeLine.gapLook(): CodeGapLook? {
    val gap = gap ?: return null
    val isWrong = state == GuidePartState.WRONG
    val fill = if (isWrong) PartLook.wrong().fill else MaterialTheme.zoonk.vizAccentSoft
    return CodeGapLook(
        fill = if (gap.text == null) Color.Transparent else fill,
        line = if (isWrong) MaterialTheme.zoonk.destructive else MaterialTheme.zoonk.vizAccent,
    )
}

/** A pattern or a formula is one line with nothing to count, so it's set larger and has no number. */
@Composable
private fun OneLine(
    line: GuideCodeLine,
    room: Int,
    scanner: CodeScanner,
) {
    val spoken = rememberSpokenCode().snippet(line.spoken)
    CodeLineText(
        remember(line, room, scanner) { line.tokens(scanner, room) },
        wraps = true,
        modifier = Modifier.litPart(line.state).clearAndSetSemantics { contentDescription = spoken },
        style = MaterialTheme.zoonkType.code.copy(fontSize = 18.sp, lineHeight = 28.sp),
        gap = line.gapLook(),
    )
}

@Composable
private fun Program(
    block: GuideCode,
    room: (Int) -> Int,
    scanner: CodeScanner,
) {
    val digits =
        block.lines.size
            .toString()
            .length
    val style = MaterialTheme.zoonkType.code.copy(lineHeight = 28.sp)
    val column = codeColumnWidth(style)
    val deepest = block.lines.maxOf { codeIndent(it.text) }
    val spoken = rememberSpokenCode()

    CodeFrame(block.label ?: block.language) { wraps ->
        block.lines.forEachIndexed { index, line ->
            CodeLine(
                number = index + 1,
                digits = digits,
                modifier = Modifier.litPart(line.state).alpha(if (line.state == GuidePartState.DIM) DIM_LINE else 1f),
                tone = if (line.state == GuidePartState.NOW) CodeLineTone.Editable else CodeLineTone.Plain,
                spoken = spoken.line(line.spoken, index + 1),
                style = style,
            ) {
                CodeLineText(
                    remember(line, room(index), scanner) { line.tokens(scanner, room(index)) },
                    wraps,
                    Modifier.weight(1f, fill = wraps),
                    style,
                    line.gapLook(),
                    column = column,
                    deepest = deepest,
                )
            }
        }
    }
}

/** What each name holds now, under the program that sets it. */
@Composable
private fun Values(values: List<GuideValue>) {
    FlowRow(
        Modifier.padding(top = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        values.forEach { (name, state, value) ->
            val isNow = state == GuidePartState.NOW
            val ink = if (isNow) MaterialTheme.zoonk.vizAccentText else MaterialTheme.colorScheme.onSurface
            Row(
                Modifier
                    .background(
                        if (isNow) MaterialTheme.zoonk.vizAccentSoft else MaterialTheme.colorScheme.surfaceContainerHigh,
                        RoundedCornerShape(ZoonkRadius.md),
                    ).padding(horizontal = 8.dp, vertical = 4.dp)
                    .semantics(mergeDescendants = true) {},
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(name, Modifier.alignByBaseline(), color = ink, style = MaterialTheme.zoonkType.code)
                Text(
                    value ?: SPOKEN_GAP,
                    Modifier.alignByBaseline(),
                    color = ink,
                    fontWeight = FontWeight.SemiBold,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

private const val NO_BREAK_SPACE = "\u00A0"
private const val EMPTY_GAP = 8
private const val SPOKEN_GAP = "…"
private const val DIM_LINE = 0.55f
