package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import java.text.BreakIterator

/** A name's first character as a mark: a whole grapheme, so a name that starts with an emoji or an accent keeps it whole. */
fun markLetter(name: String): String {
    val trimmed = name.trim()
    val graphemes = BreakIterator.getCharacterInstance().apply { setText(trimmed) }
    val end = graphemes.next().takeIf { it != BreakIterator.DONE } ?: return ""
    return trimmed.substring(0, end).uppercase()
}

/** A letter sized as a [share] of its box, so it keeps to the box at any font size, as main's rem-sized marks do. */
@Composable
fun LetterMark(
    letter: String,
    size: Dp,
    share: Float,
    color: Color,
    style: TextStyle,
    modifier: Modifier = Modifier,
) {
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Text(
            text = letter,
            modifier = Modifier.clearAndSetSemantics {},
            color = color,
            fontSize = with(LocalDensity.current) { (size * share).toSp() },
            style = style.copy(lineHeight = TextUnit.Unspecified),
            maxLines = 1,
        )
    }
}
