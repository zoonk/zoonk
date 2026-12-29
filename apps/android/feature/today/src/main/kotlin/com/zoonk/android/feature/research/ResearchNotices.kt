package com.zoonk.android.feature.research

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.MAX_PASTED_TEXT_LENGTH
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.start.AttachButton
import com.zoonk.android.feature.onboarding.start.AttachFailure
import com.zoonk.android.feature.onboarding.start.ComposerAnnouncements
import com.zoonk.android.feature.onboarding.start.ComposerNotes
import com.zoonk.android.feature.onboarding.start.MaterialChips
import com.zoonk.android.feature.onboarding.start.canUpload
import com.zoonk.android.feature.onboarding.start.followedChips
import com.zoonk.android.feature.onboarding.start.shownReadStatus
import com.zoonk.android.feature.onboarding.start.shownUploads
import com.zoonk.android.feature.onboarding.start.unreadHint
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.Suggestion
import com.zoonk.android.ui.components.SuggestionAction
import com.zoonk.android.ui.components.SuggestionActions
import com.zoonk.android.ui.components.SuggestionContentScope
import com.zoonk.android.ui.components.SuggestionDescription
import com.zoonk.android.ui.components.SuggestionHeader
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.SuggestionMainAction
import com.zoonk.android.ui.components.SuggestionMark
import com.zoonk.android.ui.components.SuggestionOpen
import com.zoonk.android.ui.components.SuggestionResult
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.theme.balanced
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.ExamDocument
import com.zoonk.api.models.ResearchUploadRequest
import com.zoonk.api.models.SourceReadStatus
import java.util.UUID

/**
 * What research asked to upload for a goal. Uploading starts research with the document, which
 * rebuilds the plan minutes later; "Not now" removes the ask for good.
 */
@Composable
fun UploadRequestNotice(
    goalId: UUID,
    request: ResearchUploadRequest?,
    store: OnboardingStore,
    visit: Int,
    layout: SuggestionLayout,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
    onAnswering: () -> Unit = {},
    onDismissed: () -> Unit = {},
    allowance: AllowanceResponse? = null,
) {
    val vm = viewModel(key = "upload-request-$goalId") { UploadRequestViewModel(store, goalId, createSavedStateHandle()) }
    val answer = vm.on(visit)
    var dismissed by remember(visit) { mutableStateOf(answer.dismissed) }
    LaunchedEffect(answer.dismissed) {
        if (answer.dismissed && !dismissed) onDismissed()
        dismissed = answer.dismissed
    }
    val shown = answer.answered ?: request
    if (shown == null || answer.dismissed) return

    val copy = requestCopy(shown)
    val thanks = stringResource(R.string.research_upload_thanks)
    // An upload still being read when it answered the ask is followed: if nothing in it can be read, the ask is back.
    val sent = answer.sent
    val sentUnreadable = sent != null && key(sent.id) { shownReadStatus(store.sources, sent) } == SourceReadStatus.UNREADABLE
    // Sending another upload clears `sent`, so the ask stays open while it's added.
    val answered = sent != null && !sentUnreadable
    val unreadable = answer.unreadable ?: sent?.title?.takeIf { sentUnreadable } ?: shown.unreadableUpload?.title
    val hint = unreadable?.let { unreadHint(listOf(it)) }
    val idle = vm.work == null
    val uploads = vm.composer.shownUploads(allowance)
    val canUpload = vm.composer.canUpload(uploads)

    Suggestion(
        label = stringResource(R.string.research_upload_label),
        summary = if (answered) thanks else hint ?: copy.title,
        layout = layout,
        mark = SuggestionMark.Symbol(R.drawable.ic_document_search),
        answered = answered,
        lineAction = if (answered) null else ({ SuggestionOpen(stringResource(R.string.research_upload_open)) }),
    ) {
        if (answered) {
            SuggestionResult(thanks)
        } else {
            SuggestionHeader(copy.title)
            if (canUpload && hint == null) SuggestionDescription(copy.body)
            hint?.let {
                SuggestionDescription(
                    it,
                    color = MaterialTheme.colorScheme.error,
                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                )
            }
            UploadBox(vm, store, visit, shown, copy.action, idle, uploads, canUpload, onCreateAccount, onSubscribe, onAnswering)
            answer.attachFailure?.let { failure ->
                Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { AttachFailure(failure, onCreateAccount, onSubscribe) }
            }
            SuggestionActions {
                SuggestionAction(stringResource(R.string.research_not_now), {
                    onAnswering()
                    vm.dismiss(visit)
                }, enabled = idle, busy = vm.work == UploadWork.Dismissing, secondary = true)
            }
        }
        if (answer.saveFailed) SuggestionSaveError()
    }
}

/**
 * The ask takes one answer: words or one chip in their place.
 */
@Composable
private fun SuggestionContentScope.UploadBox(
    vm: UploadRequestViewModel,
    store: OnboardingStore,
    visit: Int,
    request: ResearchUploadRequest,
    action: String,
    idle: Boolean,
    uploads: ShownAllowance?,
    canUpload: Boolean,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
    onAnswering: () -> Unit,
) {
    val composer = vm.composer
    val chips = followedChips(store.sources, composer.chips)
    GoalBox(
        state = vm.words,
        onSubmit = {
            onAnswering()
            vm.send(visit, request)
        },
        canSubmitEmpty = composer.chips.isNotEmpty(),
        isSubmitting = !idle || composer.isAdding,
        placeholder = stringResource(if (canUpload) R.string.research_upload_placeholder else R.string.onboarding_your_text),
        hiddenLabel = stringResource(R.string.onboarding_your_text),
        buttonBeside = false,
        wordsStyle = if (vm.words.text.isEmpty()) descriptionTextStyle.balanced() else descriptionTextStyle,
        showsWords = composer.chips.isEmpty(),
        action = { submit ->
            if (canUpload && chips.isEmpty() && vm.words.text.isBlank()) {
                AttachButton(onFile = { file, preview -> vm.addFile(visit, request, file, preview) }) { open ->
                    SuggestionMainAction(action, open, enabled = idle)
                }
            } else {
                SuggestionMainAction(
                    stringResource(R.string.conversation_send),
                    submit,
                    enabled =
                        chips.isNotEmpty() || vm.words.text.isNotBlank(),
                    busy = !idle || composer.isAdding,
                )
            }
        },
        attachments =
            if (chips.isEmpty()) {
                null
            } else {
                {
                    Box {
                        MaterialChips(chips, onRemove = vm::remove)
                        ComposerAnnouncements(composer)
                    }
                }
            },
        onPasteMaterial = { vm.paste(visit, request, it, canUpload) },
        maxLength = MAX_PASTED_TEXT_LENGTH,
    )
    ComposerNotes(
        composer,
        uploads,
        canAttach = true,
        signUpAsked = false,
        onCreateAccount,
        onSubscribe,
        showsLeft = true,
        showsFailure = vm.addedOn == visit,
    )
}

/** A change to a source the goal follows, such as a new notice. */
@Composable
fun SourceChangeNotice(
    message: String,
    layout: SuggestionLayout,
) {
    val label = stringResource(R.string.research_change_label)

    Suggestion(
        label = label,
        summary = message,
        layout = layout,
        mark = SuggestionMark.Symbol(R.drawable.ic_history),
        lineAction = null,
    ) {
        SuggestionHeader(label)
        SuggestionDescription(message, color = MaterialTheme.colorScheme.onSurface)
    }
}

private class RequestCopy(
    val title: String,
    val body: String,
    val action: String,
)

@Composable
private fun requestCopy(request: ResearchUploadRequest): RequestCopy {
    val notice = request.examDocument == ExamDocument.NOTICE

    return when {
        request.reason == ResearchUploadRequest.Reason.CLASS_MATERIAL && request.goalKind != ResearchUploadRequest.GoalKind.EXAM -> {
            RequestCopy(
                stringResource(R.string.own_material_title),
                stringResource(R.string.own_material_body),
                stringResource(R.string.research_class_action),
            )
        }

        request.reason == ResearchUploadRequest.Reason.CLASS_MATERIAL -> {
            RequestCopy(
                stringResource(R.string.research_class_title),
                stringResource(R.string.research_class_body),
                stringResource(R.string.research_class_action),
            )
        }

        request.goalKind != ResearchUploadRequest.GoalKind.EXAM -> {
            RequestCopy(
                stringResource(R.string.research_source_title),
                stringResource(R.string.research_source_body),
                stringResource(R.string.research_source_action),
            )
        }

        request.reason == ResearchUploadRequest.Reason.UNVERIFIED -> {
            RequestCopy(
                stringResource(R.string.research_unverified_title),
                stringResource(if (notice) R.string.research_notice_body else R.string.research_guide_body),
                stringResource(if (notice) R.string.research_notice_action else R.string.research_guide_action),
            )
        }

        else -> {
            RequestCopy(
                stringResource(if (notice) R.string.research_notice_title else R.string.research_guide_title),
                stringResource(if (notice) R.string.research_notice_body else R.string.research_guide_body),
                stringResource(if (notice) R.string.research_notice_action else R.string.research_guide_action),
            )
        }
    }
}
