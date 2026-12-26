package com.zoonk.android.feature.player

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow

/** Main's task frame keeps the lesson's name small and on one line, so the screen below leads and never moves. */
@Composable
fun LessonTitle(
    title: String,
    modifier: Modifier = Modifier,
) {
    Text(
        title,
        modifier,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        textAlign = TextAlign.Center,
        style = MaterialTheme.typography.titleSmall,
    )
}
