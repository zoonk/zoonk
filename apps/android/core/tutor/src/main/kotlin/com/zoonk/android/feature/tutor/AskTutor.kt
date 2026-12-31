package com.zoonk.android.feature.tutor

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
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
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyActor
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.rememberBuddyActorState
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.TooltipBox

/**
 * Main's "Ask {buddy}" after a bar's main action, on a lesson, a result, a chapter's or a subject's page: the buddy's face
 * in a square, its name as the tooltip and what it's asked about for TalkBack, opening the conversation about [scope] under
 * its [quote].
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
    val badge = if (nudged) stringResource(R.string.tutor_offer_simpler, identity.name) else null

    TooltipBox(
        positionProvider = TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Above),
        tooltip = { PlainTooltip { Text(name) } },
        state = rememberTooltipState(),
    ) {
        BadgedBox(badge = { TutorAskMark(isFilled = nudged) }) {
            OutlinedIconButton(
                onClick = onClick,
                modifier =
                    Modifier.semantics {
                        contentDescription = label
                        if (badge != null) {
                            stateDescription = badge
                            liveRegion = LiveRegionMode.Polite
                        }
                    },
            ) {
                TutorAskIcon(identity, nudged)
            }
        }
    }
}

/**
 * The buddy's face alone reads as a picture of somebody, so a question's bubble on the button's corner says what a press does.
 * It fills once the learner looks stuck.
 */
@Composable
private fun TutorAskMark(isFilled: Boolean) {
    val colors = MaterialTheme.colorScheme

    Box(Modifier.size(MARK_SIZE)) {
        Icon(
            painterResource(R.drawable.ic_contact_support_solid),
            contentDescription = null,
            tint = if (isFilled) colors.onPrimary else colors.surface,
        )
        Icon(
            painterResource(if (isFilled) R.drawable.ic_contact_support_filled else R.drawable.ic_contact_support),
            contentDescription = null,
            tint = if (isFilled) colors.primary else colors.onSurfaceVariant,
        )
    }
}

@Composable
private fun TutorAskIcon(
    identity: TutorIdentity,
    nudged: Boolean,
) {
    val look = identity.look
    val face = rememberBuddyActorState()

    LaunchedEffect(nudged) {
        if (nudged) face.play(BuddyAct.Glance)
    }

    if (look == null) {
        Icon(painterResource(R.drawable.ic_contact_support), contentDescription = null)
    } else {
        BuddyActor(look, Modifier.size(BUTTON_AVATAR_SIZE), crop = BuddyCrop.Face, state = face)
    }
}

private val BUTTON_AVATAR_SIZE = 24.dp
private val MARK_SIZE = 20.dp
