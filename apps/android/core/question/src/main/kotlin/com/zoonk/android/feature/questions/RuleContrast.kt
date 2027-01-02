package com.zoonk.android.feature.questions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ReadingText

/** A rule's forms, each over an example (main's `RuleContrast`). */
@Composable
fun RuleContrast(contrast: List<Drill.Contrast>) {
    if (contrast.isEmpty()) return
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant

    Column {
        contrast.forEachIndexed { index, row ->
            if (index > 0) HorizontalDivider()
            Column(
                Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                ReadingText(
                    contrastLabel(row.label, quiet),
                    style = MaterialTheme.typography.bodyMedium,
                )
                ReadingText(
                    row.example,
                    color = quiet,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

private fun contrastLabel(
    label: String,
    quiet: Color,
) = buildAnnotatedString {
    val parts = label.split(" + ")
    withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(parts.first()) }
    if (parts.size > 1) withStyle(SpanStyle(color = quiet)) { append(" + " + parts.drop(1).joinToString(" + ")) }
}
