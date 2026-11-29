package com.zoonk.android.feature.tutor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator

/**
 * Main's aside beside a teaching screen on wide screens, on the learner's page of a spread: two of
 * the buddy's [suggestions] for the screen, ready to send, or anything else.
 */
@Composable
fun ScreenHelp(
    identity: TutorIdentity,
    suggestions: List<TutorSuggestion>,
    onAsk: (TutorSuggestion?) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(
                painterResource(R.drawable.ic_contact_support),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                identity.askText(R.string.tutor_ask_screen),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            suggestions.take(SCREEN_SUGGESTIONS).forEach { suggestion ->
                SuggestionChip(onClick = { onAsk(suggestion) }, label = { Text(suggestion.label) })
            }
            SuggestionChip(onClick = { onAsk(null) }, label = { Text(stringResource(R.string.player_ask_something_else)) })
        }
    }
}

/**
 * The help that opens the conversation about [scope] itself, a suggestion picked waiting in its
 * composer under [quote]. The conversation shows only while the help does, so a book folding to one
 * column never covers it with a sheet.
 */
@Composable
fun ScreenHelp(
    scope: TutorScope,
    app: AppContainer,
    navigator: AppNavigator,
    suggestions: List<TutorSuggestion>,
    quote: String? = null,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val identity = tutorIdentity(summary.value)
    var open by rememberSaveable { mutableStateOf(false) }
    var offered by rememberSaveable { mutableStateOf<String?>(null) }

    ScreenHelp(identity, suggestions) { suggestion ->
        offered = suggestion?.label
        open = true
    }

    if (open) {
        TutorSheet(
            scope,
            app,
            navigator,
            identity,
            onDismiss = { open = false },
            lessonSuggestions = suggestions,
            offer = suggestions.firstOrNull { it.label == offered }?.let { TutorOffer(it) },
            onOfferTaken = { offered = null },
            quote = quote,
        )
    }
}

private const val SCREEN_SUGGESTIONS = 2
