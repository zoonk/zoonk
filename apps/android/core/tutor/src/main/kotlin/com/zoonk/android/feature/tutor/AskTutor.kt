package com.zoonk.android.feature.tutor

import androidx.compose.foundation.BorderStroke
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.TooltipBox
import com.zoonk.android.ui.components.pickedBorderColor
import com.zoonk.android.ui.theme.zoonk

/**
 * Main's "Ask {buddy}" after a bar's main action, on a lesson, a result, a chapter's or a subject's page: a question's
 * bubble in a square, the buddy's name as the tooltip and what it's asked about for TalkBack, opening the conversation
 * about [scope] under its [quote].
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
    val summary by app.learnerSummary.summary.collectShown()
    val identity = tutorIdentity(summary.value)
    TutorAskButton(scope, identity) { open = true }
    if (open) {
        TutorConversation(
            scope,
            app,
            navigator,
            identity,
            lessonSuggestions,
            quote = quote?.let { TutorQuote(it) },
            onDismiss = { open = false },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TutorAskButton(
    scope: TutorScope,
    identity: TutorIdentity,
    nudged: Boolean = false,
    onClick: () -> Unit,
) {
    val name = identity.askText()
    val label = askLabel(scope, identity)
    val offer = if (nudged) stringResource(R.string.tutor_offer_simpler, identity.name) else null

    TooltipBox(
        positionProvider = TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Above),
        tooltip = { PlainTooltip { Text(name) } },
        state = rememberTooltipState(),
    ) {
        OutlinedIconButton(
            onClick = onClick,
            modifier =
                Modifier.semantics {
                    contentDescription = label
                    if (offer != null) {
                        stateDescription = offer
                        liveRegion = LiveRegionMode.Polite
                    }
                },
            colors =
                IconButtonDefaults.outlinedIconButtonColors(
                    containerColor = if (nudged) MaterialTheme.zoonk.selectedTint else Color.Transparent,
                    contentColor = MaterialTheme.colorScheme.onSurface,
                ),
            border = BorderStroke(1.dp, if (nudged) pickedBorderColor() else MaterialTheme.colorScheme.outline),
        ) {
            Icon(painterResource(R.drawable.ic_contact_support), contentDescription = null)
        }
    }
}
