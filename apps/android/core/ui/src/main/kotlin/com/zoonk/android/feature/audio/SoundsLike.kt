package com.zoonk.android.feature.audio

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

@Composable
fun SoundsLike(
    word: String,
    respelling: String?,
    language: String,
    modifier: Modifier = Modifier,
    romanization: String? = null,
) {
    Column(modifier) {
        Named(word, respelling, language)
        romanization?.let {
            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun Named(
    word: String,
    respelling: String?,
    language: String,
) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            word,
            Modifier.alignByBaseline(),
            style = MaterialTheme.typography.bodyLarge.copy(localeList = LocaleList(language)),
            fontWeight = FontWeight.SemiBold,
        )
        respelling?.let {
            Text(
                stringResource(R.string.player_sounds_like, it),
                Modifier.alignByBaseline(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}
