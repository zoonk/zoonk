package com.zoonk.schools.student.reading

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.zoonk.android.ui.theme.animationsOff

/** Where the word they're on is kept: the upper half of the screen, so nobody has to scroll while reading. */
private const val LOW = 0.55f

/**
 * A text in letters big enough to follow with a finger. While someone reads, what's behind them is dark and the rest waits.
 * Nothing marks a word as wrong: that's for afterward.
 */
@Composable
internal fun TextToRead(
    paragraphs: List<List<ReadWord>>,
    at: Int?,
    scroll: ScrollState,
) {
    val waiting = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
    val style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Medium, lineHeight = 1.7.em)
    val isStill = animationsOff()
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        paragraphs.forEach { words ->
            val first = words.first().index
            val here = at?.takeIf { it in first..words.last().index }
            var top by remember { mutableFloatStateOf(0f) }
            var drawn by remember { mutableStateOf<TextLayoutResult?>(null) }
            val shown =
                remember(words, at, waiting) {
                    buildAnnotatedString {
                        words.forEach { word ->
                            if (at != null &&
                                word.index >= at
                            ) {
                                withStyle(SpanStyle(color = waiting)) { append(word.text) }
                            } else {
                                append(word.text)
                            }
                        }
                    }
                }
            LaunchedEffect(here) {
                val layout = drawn ?: return@LaunchedEffect
                val word = here ?: return@LaunchedEffect
                val start = words.take(word - first).sumOf { it.text.length }.coerceAtMost(layout.layoutInput.text.length)
                val bottom = top + layout.getLineBottom(layout.getLineForOffset(start))
                val line = scroll.viewportSize * LOW
                if (bottom - scroll.value <= line) return@LaunchedEffect
                val to = (bottom - line / 2).toInt()
                if (isStill) scroll.scrollTo(to) else scroll.animateScrollTo(to)
            }
            Text(shown, Modifier.onPlaced { top = it.positionInParent().y }, onTextLayout = { drawn = it }, style = style)
        }
    }
}
