package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.LinkText

val PAGE_PADDING = 16.dp

@Composable
fun SectionNote(
    text: AnnotatedString,
    modifier: Modifier = Modifier,
) {
    LinkText(
        text = text,
        modifier = modifier.padding(horizontal = PAGE_PADDING),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodySmall,
    )
}
