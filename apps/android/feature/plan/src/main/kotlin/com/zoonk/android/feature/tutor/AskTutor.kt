package com.zoonk.android.feature.tutor

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton

enum class AskTutorAppearance { Button, Icon }

/**
 * Main's "Ask {buddy}" on a chapter, subject, mock or plan page: it opens the conversation about it
 * in a sheet, which keeps its draft and answer while the page is open.
 */
@Composable
fun AskTutor(
    scope: TutorScope,
    app: AppContainer,
    navigator: AppNavigator,
    modifier: Modifier = Modifier,
    appearance: AskTutorAppearance = AskTutorAppearance.Button,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val identity = tutorIdentity(summary.value)
    val label = askLabel(scope, identity)
    var open by rememberSaveable { mutableStateOf(false) }

    when (appearance) {
        AskTutorAppearance.Button -> {
            OutlinedButton(onClick = { open = true }, modifier = modifier.semantics { contentDescription = label }) {
                if (identity.look != null) TutorAvatar(identity, BUTTON_AVATAR_SIZE, Modifier.padding(end = 8.dp))
                Text(identity.askText())
            }
        }

        AskTutorAppearance.Icon -> {
            IconButton(onClick = { open = true }, modifier = modifier.semantics { contentDescription = label }) { TutorAskIcon(identity) }
        }
    }

    if (open) TutorSheet(scope, app, navigator, identity, onDismiss = { open = false })
}

/**
 * Main's "Ask {buddy}" after a task's main action, as on a lesson's screen: the buddy's face in a
 * square, its words as the tooltip, opening the conversation about [scope] under its [quote].
 */
@Composable
fun TutorAskButton(
    scope: TutorScope,
    app: AppContainer,
    navigator: AppNavigator,
    lessonSuggestions: List<TutorSuggestion> = emptyList(),
    quote: String? = null,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    TutorAskButton(scope, app, navigator, open, onOpenChange = { open = it }, lessonSuggestions, quote = quote)
}

/** The ask button whose conversation the screen also opens from elsewhere, as a lesson's offers do. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TutorAskButton(
    scope: TutorScope,
    app: AppContainer,
    navigator: AppNavigator,
    open: Boolean,
    onOpenChange: (Boolean) -> Unit,
    lessonSuggestions: List<TutorSuggestion> = emptyList(),
    offer: TutorOffer? = null,
    onOfferTaken: () -> Unit = {},
    quote: String? = null,
    nudged: Boolean = false,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val identity = tutorIdentity(summary.value)
    val label = identity.askText()

    TooltipBox(
        positionProvider = TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Above),
        tooltip = { PlainTooltip { Text(label) } },
        state = rememberTooltipState(),
    ) {
        // A dot while the buddy has another way to explain what the learner keeps missing ready.
        BadgedBox(badge = { if (nudged) Badge(containerColor = MaterialTheme.colorScheme.primary) }) {
            OutlinedIconButton(onClick = { onOpenChange(true) }, modifier = Modifier.semantics { contentDescription = label }) {
                TutorAskIcon(identity)
            }
        }
    }

    if (open) {
        TutorSheet(scope, app, navigator, identity, onDismiss = { onOpenChange(false) }, lessonSuggestions, offer, onOfferTaken, quote)
    }
}

/** The buddy's face, or main's question bubble (lucide message-circle-question) for a learner without one. */
@Composable
private fun TutorAskIcon(identity: TutorIdentity) {
    if (identity.look == null) {
        Icon(painterResource(R.drawable.ic_contact_support), contentDescription = null)
    } else {
        TutorAvatar(identity, BUTTON_AVATAR_SIZE)
    }
}

private val BUTTON_AVATAR_SIZE = 24.dp
