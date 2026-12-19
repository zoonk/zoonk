package com.zoonk.android.feature.audio

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.style.TextDecoration
import com.zoonk.android.R
import com.zoonk.android.ui.richtext.drawWordLine

enum class HeardStatus { Correct, Different, Missed }

/** Compose has no wavy text decoration, so a different word's text draws its wave with [drawWordLine]. */
@Composable
fun heardWordStyle(status: HeardStatus): SpanStyle =
    when (status) {
        HeardStatus.Correct -> SpanStyle(color = MaterialTheme.colorScheme.onTertiaryContainer)
        HeardStatus.Different -> SpanStyle(color = MaterialTheme.colorScheme.error)
        HeardStatus.Missed -> SpanStyle(color = MaterialTheme.colorScheme.onSurfaceVariant, textDecoration = TextDecoration.LineThrough)
    }

@Composable
fun heardWordLabel(
    text: String,
    status: HeardStatus,
    heard: String?,
): String =
    when (status) {
        HeardStatus.Correct -> text
        HeardStatus.Missed -> stringResource(R.string.player_word_not_heard, text)
        HeardStatus.Different -> stringResource(R.string.player_word_heard_as, text, heard.orEmpty())
    }
