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
import com.zoonk.android.feature.audio.MicrophoneOff
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.api.models.LanguageConversationIntro

/**
 * Main's call intro: about how long and at what level, the situation, who answers, how the call
 * goes, and the goals to get across, with the call's main action (or the gate for a locked call).
 * The microphone is asked for on that action; a refusal stays here, with nothing reserved.
 */
@Composable
internal fun CallIntro(
    conversation: LanguageConversationIntro,
    onClose: () -> Unit,
    actions: @Composable () -> Unit,
    lengths: (@Composable () -> Unit)? = null,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
) {
    val locale = currentLocale()
    val character = conversation.character
    val time = formatMinutes(conversation.minutes.toInt(), locale)
    val goals: @Composable () -> Unit = {
        Column {
            SectionTitle(stringResource(R.string.conversation_goals))
            Checklist(conversation.objectives, conversation.targetLanguage, met = { false }, describe = true)
            lengths?.invoke()
        }
    }

    CallFrame(
        title = { CallTitle(conversationTitle(conversation)) },
        onClose = onClose,
        blockSkip = blockSkip,
        bottomBar = actions,
        aside = { goals() },
        barUnderAside = true,
    ) { beside ->
        item(key = "header") {
            Column(Modifier.callItem(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (lengths == null) Eyebrow(stringResource(R.string.conversation_intro_meta, time, conversation.level.value))
                Text(conversation.title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
            }
        }
        item(key = "character") {
            CharacterRow(
                character.name,
                stringResource(R.string.conversation_character_detail, character.role, character.place),
                Modifier.callItem(),
            )
        }
        item(key = "situation") {
            Text(conversation.situation, Modifier.callItem(), style = MaterialTheme.typography.bodyLarge)
        }
        if (!beside) {
            item(key = "goals") { Column(Modifier.callItem()) { goals() } }
        }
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
    starting: Boolean = false,
    failed: Boolean = false,
    label: String? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (launcher.micBlocked) {
            // The message takes the place of the button that had focus, so focus moves to it.
            val message = remember { FocusRequester() }
            LaunchedEffect(Unit) { message.requestFocus() }
            if (launcher.canAskAgain) {
                Text(
                    stringResource(R.string.audio_microphone_off_title),
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    style = MaterialTheme.typography.titleSmall,
                )
                OutlinedButton(onClick = { launcher.start(false) }, modifier = Modifier.focusRequester(message)) {
                    Text(stringResource(R.string.conversation_try_again))
                }
            } else {
                MicrophoneOff(stringResource(R.string.conversation_mic_off, characterName), Modifier.focusRequester(message).focusable())
            }
            Button(onClick = launcher.typeInstead, modifier = Modifier.barAction()) {
                Icon(painterResource(R.drawable.ic_keyboard), contentDescription = null, modifier = Modifier.size(ButtonDefaults.IconSize))
                Spacer(Modifier.size(ButtonDefaults.IconSpacing))
                Text(stringResource(R.string.conversation_type_instead))
            }
            return@Column
        }
        if (failed) {
            Text(
                stringResource(R.string.conversation_start_failed),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        StartCallButton(
            starting = starting,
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
