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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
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

@Composable
fun NumberedRows(
    count: Int,
    modifier: Modifier = Modifier,
    small: Boolean = false,
    row: @Composable ColumnScope.(index: Int) -> Unit,
) {
    Column(
        modifier.semantics { collectionInfo = CollectionInfo(rowCount = count, columnCount = 1) },
        verticalArrangement = Arrangement.spacedBy(if (small) 12.dp else 0.dp),
    ) {
        repeat(count) { index ->
            if (index > 0 && !small) HorizontalDivider()
            NumberedLine(
                // A list of one has nothing to count, so its row keeps the title's edge.
                if (count > 1) index + 1 else null,
                Modifier
                    .semantics(mergeDescendants = true) {
                        collectionItemInfo = CollectionItemInfo(rowIndex = index, rowSpan = 1, columnIndex = 0, columnSpan = 1)
                    }.padding(vertical = if (small) 0.dp else 12.dp),
                small,
            ) { row(index) }
        }
    }
}

@Composable
fun NumberedLine(
    number: Int?,
    modifier: Modifier = Modifier,
    small: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(if (small) 8.dp else 12.dp)) {
        if (number != null) {
            Text(
                text = formatNumber(number.toDouble(), currentLocale()) + ".",
                modifier = Modifier.alignByBaseline().widthIn(min = NUMBER_WIDTH).clearAndSetSemantics {},
                color = MaterialTheme.zoonk.faint,
                style =
                    (if (small) MaterialTheme.typography.bodyMedium else MaterialTheme.zoonkType.lessonText)
                        .withTabularFigures()
                        .copy(fontWeight = FontWeight.SemiBold),
            )
        }
        Column(Modifier.weight(1f).alignByBaseline(), verticalArrangement = Arrangement.spacedBy(4.dp), content = content)
    }
}

private val NUMBER_WIDTH = 16.dp
