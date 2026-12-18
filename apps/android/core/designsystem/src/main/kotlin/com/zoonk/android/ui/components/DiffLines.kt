package com.zoonk.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.WORDS_MARK
import com.zoonk.android.ui.format.withWords
import com.zoonk.android.ui.richtext.RichTextLine
import com.zoonk.android.ui.richtext.SpokenText
import com.zoonk.android.ui.theme.Geist
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType

enum class DiffKind { Added, Context, Removed, Result }

/** [spoken] is what TalkBack says instead of [text], such as a formula in words. */
class DiffLine(
    val kind: DiffKind,
    val text: AnnotatedString,
    val spoken: String? = null,
) {
    constructor(kind: DiffKind, text: String) : this(kind, AnnotatedString(text))
}

/** Main's `DiffLines`: [removed] and [added] name each side's lines for TalkBack. */
@Composable
fun DiffLines(
    lines: List<DiffLine>,
    added: String,
    modifier: Modifier = Modifier,
    removed: String? = null,
    mono: Boolean = true,
) {
    val shape = RoundedCornerShape(ZoonkRadius.lg)

    Column(
        modifier
            .fillMaxWidth()
            .clip(shape)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape),
    ) {
        lines.forEachIndexed { index, line ->
            val (container, content) = line.colors()
            val label =
                when (line.kind) {
                    DiffKind.Added, DiffKind.Result -> added
                    DiffKind.Removed -> removed
                    DiffKind.Context -> null
                }
            val words = line.spoken?.let(::AnnotatedString) ?: line.text
            val spoken = label?.let { withWords(stringResource(R.string.diff_line_spoken, it, WORDS_MARK), words) } ?: words
            val style = MaterialTheme.zoonkType.diff.let { if (mono) it else it.copy(fontFamily = Geist) }
            val markWidth = with(LocalDensity.current) { style.lineHeight.toDp().coerceAtLeast(20.dp) }
            Row(
                Modifier
                    .fillMaxWidth()
                    .background(container)
                    .padding(
                        start = 12.dp,
                        end = 12.dp,
                        top = if (index == 0) 5.dp else 1.dp,
                        bottom = if (index == lines.lastIndex) 5.dp else 1.dp,
                    ).clearAndSetSemantics { text = spoken },
            ) {
                val mark =
                    when (line.kind) {
                        DiffKind.Added -> "+"
                        DiffKind.Removed -> "−"
                        DiffKind.Result -> "✓"
                        DiffKind.Context -> null
                    }
                // A plain line keeps the mark's room, so every line's text starts in one column.
                Text(mark.orEmpty(), Modifier.width(markWidth), style = style, color = content)
                RichTextLine(SpokenText(line.text, line.spoken), Modifier, style.copy(color = content))
            }
        }
    }
}

@Composable
private fun DiffLine.colors(): Pair<Color, Color> {
    val colors = MaterialTheme.colorScheme
    return when (kind) {
        DiffKind.Added, DiffKind.Result -> colors.tertiaryContainer to colors.onTertiaryContainer
        DiffKind.Removed -> colors.errorContainer to colors.onErrorContainer
        DiffKind.Context -> Color.Transparent to colors.onSurfaceVariant
    }
}
