package com.zoonk.android.feature.activities

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.AnswerResult

/** Main's `ExplainLines`: what a board's check has to say in words, one line each, under an optional [label]. */
@Composable
fun ExplainLines(
    label: String? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        label?.let {
            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.titleSmall)
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), content = content)
    }
}

/** A line's ✓ or ✕ as [ExplainLine]'s lead, on its first line and as large as its words; without a [result] it holds the room. */
@Composable
fun ExplainMark(
    result: AnswerResult?,
    modifier: Modifier = Modifier,
) {
    LineMarker(MaterialTheme.typography.bodyMedium) {
        Box(modifier.width(MARK_SIZE), contentAlignment = Alignment.Center) { result?.let { ActivityResultMark(it) } }
    }
}

/** How wide an [ExplainMark] is, so a line without one can start where the marked lines' words do. */
@Composable
fun explainMarkSize(): Dp = MARK_SIZE * LocalDensity.current.fontScale

private val MARK_SIZE = 16.dp

/** Main's `ExplainLine`: a line's own words, a number or a mark before them ([lead]) and, under them, why ([note]). */
@Composable
fun ExplainLine(
    modifier: Modifier = Modifier,
    lead: (@Composable RowScope.() -> Unit)? = null,
    note: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    Row(modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        lead?.invoke(this)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            ProvideTextStyle(MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium)) { content() }
            note?.let {
                ProvideTextStyle(MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)) { it() }
            }
        }
    }
}
