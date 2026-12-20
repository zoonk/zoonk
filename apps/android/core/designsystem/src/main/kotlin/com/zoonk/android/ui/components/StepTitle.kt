package com.zoonk.android.ui.components

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import com.zoonk.android.R

@Composable
fun StepTitle(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    textAlign: TextAlign? = null,
) {
    WholeWordsText(
        text = text,
        style = MaterialTheme.typography.headlineMedium,
        modifier = modifier.semantics { heading() },
        color = color,
        textAlign = textAlign,
    )
}

/** Main's shimmering "Saving your progress…", in a task's end title's place until the task is saved. */
@Composable
fun SavingProgressTitle(modifier: Modifier = Modifier) {
    ShimmerText(
        stringResource(R.string.player_saving_progress),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.headlineMedium,
        modifier = modifier.semantics { heading() },
    )
}
