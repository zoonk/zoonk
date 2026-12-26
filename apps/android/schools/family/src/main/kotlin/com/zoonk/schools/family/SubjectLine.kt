package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.schools.ui.schoolSubject
import com.zoonk.schools.ui.writtenIn

/** What a teacher wrote, over its subject's own mark. */
@Composable
internal fun SubjectLine(
    words: String,
    language: String,
    subject: String,
    subjectKey: String,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        TeachersWords(words, language)
        SubjectName(subject, subjectKey)
    }
}

@Composable
internal fun TeachersWords(
    words: String,
    language: String,
) = Text(words, Modifier.fillMaxWidth(), style = MaterialTheme.typography.titleMedium.writtenIn(language))

@Composable
internal fun SubjectName(
    name: String,
    subjectKey: String,
    trailing: @Composable RowScope.() -> Unit = {},
) {
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        SubjectGlyph(schoolSubject(subjectKey))
        Text(
            name,
            Modifier.weight(1f),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        trailing()
    }
}
