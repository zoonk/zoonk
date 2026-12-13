package com.zoonk.android.feature.conversation

import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TrackShown
import com.zoonk.android.feature.audio.MicrophoneOff
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.api.models.LanguageConversationIntro

/** What the intro's Start does now. */
enum class CallIntroStart { Idle, Starting, Failed, PlusRequired }

/**
 * Main's call intro: about how long and at what level, the situation, who answers, how the call
 * goes, and the goals to get across, with the call's main action (or the gate for a locked call).
 * The microphone is asked for on that action; a refusal stays here, with nothing reserved.
 */
@Composable
internal fun CallIntro(
    conversation: LanguageConversationIntro,
    start: CallIntroStart,
    launcher: CallLauncher,
    onSubscribe: () -> Unit,
    onClose: () -> Unit,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
) {
    val locale = currentLocale()
    val character = conversation.character
    val time = formatMinutes(conversation.minutes.toInt(), locale)
    // A role-play's character answers a phone call; an exam's examiner runs its own format.
    val rolePlay =
        conversation.kind == LanguageConversationIntro.Kind.PRACTICE || conversation.kind == LanguageConversationIntro.Kind.CHECKPOINT
    val goals: @Composable () -> Unit = {
        Column {
            SectionTitle(stringResource(R.string.conversation_get_across))
            Checklist(conversation.objectives, conversation.targetLanguage, met = { false }, describe = true)
        }
    }

    CallFrame(
        title = { CallTitle(conversationTitle(conversation)) },
        onClose = onClose,
        blockSkip = blockSkip,
        bottomBar = {
            CallStartActions(
                launcher,
                character.name,
                start,
                onSubscribe,
                label = if (rolePlay) stringResource(R.string.conversation_call, character.name) else null,
            )
        },
        aside = {
            goals()
            CallIntroNote(start)
        },
        barUnderAside = true,
    ) { beside ->
        item(key = "header") {
            Column(Modifier.callItem(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Eyebrow(stringResource(R.string.conversation_intro_meta, time, conversation.level.value))
                Text(conversation.title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
                Text(conversation.situation, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
            }
        }
        item(key = "character") {
            CharacterRow(
                character.name,
                stringResource(R.string.conversation_character_detail, character.role, character.place),
                Modifier.callItem(),
            )
        }
        if (!beside) {
            item(key = "goals") { Column(Modifier.callItem()) { goals() } }
            item(key = "notice") { CallIntroNote(start, Modifier.callItem()) }
        }
    }
}

@Composable
internal fun CallIntroNote(
    start: CallIntroStart,
    modifier: Modifier = Modifier,
) {
    if (start == CallIntroStart.PlusRequired) {
        GateWords(
            stringResource(R.string.conversation_challenge_gate_title),
            stringResource(R.string.conversation_challenge_gate_line),
            modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
    } else {
        CallNote(stringResource(R.string.conversation_sound_note), R.drawable.ic_volume_up, modifier)
    }
}

/**
 * The call's main action, or, once the microphone was refused, a way to call by typing and the way
 * to the settings that allow it. [label] names the action; without one it starts the call.
 */
@Composable
internal fun CallStartActions(
    launcher: CallLauncher,
    characterName: String,
    start: CallIntroStart,
    onSubscribe: () -> Unit,
    label: String? = null,
) {
    if (start == CallIntroStart.PlusRequired) {
        TrackShown(AnalyticsEvent.SubscriptionGateShown)
        Button(onClick = onSubscribe, modifier = Modifier.barAction()) { Text(stringResource(R.string.subscription_subscribe)) }
        return
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (launcher.micBlocked) {
            // The message takes the place of the button that had focus, so focus moves to it.
            val message = remember { FocusRequester() }
            LaunchedEffect(Unit) { message.requestFocus() }
            MicrophoneOff(stringResource(R.string.conversation_mic_off, characterName), Modifier.focusRequester(message).focusable())
            Button(onClick = launcher.typeInstead, modifier = Modifier.barAction()) {
                Icon(painterResource(R.drawable.ic_keyboard), contentDescription = null, modifier = Modifier.size(ButtonDefaults.IconSize))
                Spacer(Modifier.size(ButtonDefaults.IconSpacing))
                Text(stringResource(R.string.conversation_type_instead))
            }
            return@Column
        }
        if (start == CallIntroStart.Failed) {
            Text(
                stringResource(R.string.conversation_start_failed),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        StartCallButton(
            starting = start == CallIntroStart.Starting,
            onClick = { launcher.start(false) },
            modifier = Modifier.barAction(),
            label = label ?: stringResource(R.string.conversation_start),
        )
    }
}

@Composable
internal fun StartCallButton(
    starting: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    label: String = stringResource(R.string.conversation_start),
    enabled: Boolean = true,
) {
    Button(busy = starting, onClick = onClick, modifier = modifier, enabled = enabled) { Text(label) }
}
