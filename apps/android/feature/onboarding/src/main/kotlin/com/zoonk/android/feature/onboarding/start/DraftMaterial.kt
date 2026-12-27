package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.MAX_PASTED_TEXT_LENGTH
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.SourceReadStatus

/**
 * The learner's words name material they have and nothing came with them: they add it before anything is planned, or go on
 * without it. While the box is empty the main action is the picker itself; a guest's opens once they have an account,
 * which keeps what they wrote or pasted here.
 */
@Composable
internal fun ColumnScope.OwnMaterialStep(
    vm: StartGoalViewModel,
    store: OnboardingStore,
    draft: PathOnboardingDraft,
    hasAccount: Boolean,
    language: String,
    uploads: ShownAllowance?,
    actions: StartActions,
) {
    val composer = vm.composer
    val shownUploads = uploads.takeIf { hasAccount }
    val canUpload = composer.canUpload(shownUploads)
    val ready = vm.materialReady(changed = composer.chips.isNotEmpty())
    var asked by rememberSaveable(draft.id.toString()) { mutableStateOf(false) }
    val asksAccount = !hasAccount && (asked || composer.chips.isNotEmpty())
    val send: () -> Unit = {
        when {
            !hasAccount -> asked = true
            ready -> vm.saveMaterial(draft, language)
        }
    }

    OnboardingHeading(stringResource(R.string.own_material_title), stringResource(R.string.own_material_body))
    DraftMaterialBox(
        vm = vm,
        store = store,
        draft = draft,
        hasAccount = hasAccount,
        language = language,
        uploads = shownUploads,
        canUpload = canUpload,
        canSubmitEmpty = composer.chips.isNotEmpty(),
        attaches = composer.chips.isNotEmpty(),
        onSubmit = send,
        onSignUp = { asked = true },
        actions = actions,
    )

    OnboardingActions(note = if (asksAccount) ({ AccountNote() }) else null) {
        TaskActions { main ->
            QuietAction(onClick = { vm.goOnWithoutMaterial(draft) }, enabled = !vm.sendsMaterial) {
                Text(stringResource(R.string.onboarding_not_now))
            }
            when {
                asksAccount -> {
                    CreateAccountButton(actions.createAccount, main)
                }

                ready || !canUpload || composer.chips.isNotEmpty() -> {
                    Button(onClick = send, modifier = main, enabled = ready, busy = vm.sendsMaterial) {
                        Text(stringResource(R.string.onboarding_continue))
                    }
                }

                else -> {
                    AttachButton(
                        onFile = { file, preview -> vm.addFile(file, language, preview) },
                        modifier = main,
                        onSignUp = { asked = true }.takeUnless { hasAccount },
                    ) { open ->
                        // `main` again, so the bar's keyboard shortcut reaches it inside its menu's box.
                        Button(onClick = open, modifier = main.fillMaxWidth()) {
                            Text(stringResource(R.string.onboarding_attach_material))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AccountNote() {
    Text(
        stringResource(R.string.onboarding_attach_sign_in),
        modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** The material a draft was read with, to change from its card. */
@Composable
internal fun MaterialEditor(
    vm: StartGoalViewModel,
    store: OnboardingStore,
    draft: PathOnboardingDraft,
    language: String,
    uploads: ShownAllowance?,
    actions: StartActions,
) {
    val retained = draft.sources.filterNot { it.readStatus == SourceReadStatus.UNREADABLE }.map { it.id.toString() }
    val changed =
        followedChips(store.sources, vm.composer.chips, vm.gone)
            .any { it.chip.key !in retained && it.status != ChipStatus.Unreadable }
    val canUpload = vm.composer.canUpload(uploads)
    val ready = vm.materialReady(changed)
    val save = { if (ready) vm.saveMaterial(draft, language) }
    TitledSheet(
        title = stringResource(R.string.onboarding_row_material),
        onDismiss = { vm.dismissMaterial(draft) },
        footer = {
            Button(
                onClick = save,
                modifier = Modifier.fillMaxWidth(),
                enabled = ready,
                busy = vm.sendsMaterial,
                size = ButtonSize.Large,
            ) {
                Text(stringResource(R.string.onboarding_save))
            }
        },
    ) {
        DraftMaterialBox(
            vm = vm,
            store = store,
            draft = draft,
            hasAccount = true,
            language = language,
            uploads = uploads,
            canUpload = canUpload,
            canSubmitEmpty = changed,
            attaches = true,
            onSubmit = save,
            onSignUp = {},
            actions = actions,
            modifier = Modifier.padding(vertical = 4.dp),
        )
    }
}

/** Whether the box can go: words with room for them as a piece, or, with none, material that [changed]. */
private fun StartGoalViewModel.materialReady(changed: Boolean): Boolean =
    gone.isEmpty() && if (materialWords.text.isNotBlank()) !composer.isFull else changed

private val StartGoalViewModel.sendsMaterial get() = isRegistering || isMaterialHeld

/** The words, files and links that are a draft's material, with what the box couldn't take under them. */
@Composable
private fun DraftMaterialBox(
    vm: StartGoalViewModel,
    store: OnboardingStore,
    draft: PathOnboardingDraft,
    hasAccount: Boolean,
    language: String,
    uploads: ShownAllowance?,
    canUpload: Boolean,
    canSubmitEmpty: Boolean,
    attaches: Boolean,
    onSubmit: () -> Unit,
    onSignUp: () -> Unit,
    actions: StartActions,
    modifier: Modifier = Modifier,
) {
    VisitOf(vm.materialEditVisit)
    val resolver = LocalContext.current.contentResolver
    val composer = vm.composer
    val shown = followedChips(store.sources, composer.chips, vm.gone)
    if (vm.isMaterialHeld && !composer.isAdding) LaunchedEffect(Unit) { vm.sendHeldMaterial(draft, language) }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        GoalBox(
            state = vm.materialWords,
            onSubmit = { onSubmit() },
            showsWords = !composer.isFull || vm.materialWords.text.isNotEmpty(),
            canSubmitEmpty = canSubmitEmpty,
            isSubmitting = vm.sendsMaterial,
            placeholder = stringResource(if (canUpload) R.string.research_upload_placeholder else R.string.onboarding_your_text),
            hiddenLabel = stringResource(R.string.onboarding_row_material),
            buttonBeside = false,
            pinSubmit = {},
            wordsStyle = MaterialTheme.typography.bodyLarge,
            maxLength = MAX_PASTED_TEXT_LENGTH,
            leading =
                if (attaches && canUpload) {
                    {
                        AttachButton(
                            onFile = { file, preview -> vm.addFile(file, language, preview) },
                            enabled = !composer.isFull && !vm.sendsMaterial,
                            onSignUp = onSignUp.takeUnless { hasAccount },
                        )
                    }
                } else {
                    null
                },
            attachments =
                if (shown.isNotEmpty()) {
                    {
                        Box {
                            MaterialChips(shown, onRemove = vm::removeAttached.takeUnless { vm.isRegistering })
                            ComposerAnnouncements(composer)
                        }
                    }
                } else {
                    null
                },
            onPasteMaterial = { vm.pasteMaterial(it, hasAccount, canUpload, language) },
            onReceiveFiles = { uris ->
                if (hasAccount) {
                    vm.receivePictures(uris.map { resolver.picked(it) to it.toString() }, true, canUpload, language)
                } else {
                    onSignUp()
                }
            },
        )
        // A guest's way to an account is the bar's.
        ComposerNotes(composer, uploads, true, false, actions.createAccount, actions.subscribe, showsLeft = true)
        UnreadableNote(shown)
        GoalErrorAlert(vm.entryError, actions.createAccount, actions.openPlan, actions.subscribe)
    }
}
