package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.CollectionItemInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collectionInfo
import androidx.compose.ui.semantics.collectionItemInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType

@Composable
fun LessonSummaryIdeas(
    ideas: List<String>,
    modifier: Modifier = Modifier,
) {
    NumberedRows(ideas.size, modifier) { index ->
        RichInlineText(text = ideas[index], style = MaterialTheme.zoonkType.lessonText)
    }
}

/**
 * Main's `divided-rows` of `NumberedLine`s: [count] rows with a hairline between them, each one item of a list a
 * screen reader counts and reads whole. [small] draws them at a page list's size.
 */
@Composable
fun NumberedRows(
    count: Int,
    modifier: Modifier = Modifier,
    small: Boolean = false,
    row: @Composable ColumnScope.(index: Int) -> Unit,
) {
    Column(modifier.semantics { collectionInfo = CollectionInfo(rowCount = count, columnCount = 1) }) {
        repeat(count) { index ->
            if (index > 0) HorizontalDivider()
            NumberedLine(
                index + 1,
                Modifier
                    .semantics(mergeDescendants = true) {
                        collectionItemInfo = CollectionItemInfo(rowIndex = index, rowSpan = 1, columnIndex = 0, columnSpan = 1)
                    }.padding(vertical = if (small) 8.dp else 12.dp),
                small,
            ) { row(index) }
        }
    }
}

/**
 * Main's `NumberedLine`: a small muted number in mono on the first line's baseline, its lines beside it, a lesson
 * screen's or, [small], a page list's. The number is drawn, not read: the list's position says it.
 */
@Composable
fun NumberedLine(
    number: Int,
    modifier: Modifier = Modifier,
    small: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(if (small) 8.dp else 12.dp)) {
        Text(
            text = formatNumber(number.toDouble(), currentLocale()),
            modifier = Modifier.alignByBaseline().widthIn(min = NUMBER_WIDTH).clearAndSetSemantics {},
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = (if (small) MaterialTheme.typography.bodySmall else MaterialTheme.typography.bodyMedium).monoNumber(),
        )
        Column(Modifier.weight(1f).alignByBaseline(), verticalArrangement = Arrangement.spacedBy(4.dp), content = content)
    }
}

fun TextStyle.monoNumber(): TextStyle = copy(fontFamily = GeistMono).withTabularFigures()

private val NUMBER_WIDTH = 16.dp
