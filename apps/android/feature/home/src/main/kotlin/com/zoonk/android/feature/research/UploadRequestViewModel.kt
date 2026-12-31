package com.zoonk.android.feature.research

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.serialization.saved
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.start.KeptChip
import com.zoonk.android.feature.onboarding.start.MaterialComposer
import com.zoonk.api.models.ResearchUploadRequest
import com.zoonk.api.models.SourceReadStatus
import kotlinx.coroutines.launch
import java.util.UUID

internal enum class UploadWork { Sending, Dismissing }

/** What the learner did with the ask on one visit to Learn; the next visit shows the ask as Learn reads it. */
internal data class UploadAnswer(
    val visit: Int,
    /** The ask as it was answered on this visit, still shown once Learn no longer lists it. */
    val answered: ResearchUploadRequest? = null,
    /** The upload that answered it, followed while it's still being read. */
    val sent: AttachedSource? = null,
    val dismissed: Boolean = false,
    val attachFailure: WriteOutcome<*>? = null,
    /** The title of what research couldn't read on this visit, as Learn's `unreadableUpload` says on the next. */
    val unreadable: String? = null,
    val saveFailed: Boolean = false,
)

/**
 * The ask's box holds one piece of material: words typed or pasted, which are the material, or one file, photo, link or
 * long paste in their place. Sending registers what's still on the device, then answers the ask with it.
 */
@OptIn(SavedStateHandleSaveableApi::class)
internal class UploadRequestViewModel(
    private val store: OnboardingStore,
    private val goalId: UUID,
    handle: SavedStateHandle,
) : ViewModel() {
    private var answer by mutableStateOf(UploadAnswer(visit = -1))

    var work by mutableStateOf<UploadWork?>(null)
        private set

    /** Kept here so the words typed survive the ask moving between the sheet and the panel beside Learn. */
    val words = handle.saveable(key = "words", saver = TextFieldState.Saver) { TextFieldState() }

    /** The Learn visit the box's last add belongs to: its failure shows only on that visit. */
    var addedOn by mutableIntStateOf(-1)
        private set

    private var material by handle.saved(key = "material") { emptyList<KeptChip>() }

    /**
     * What the box adds isn't linked to the goal: the answer links it, so a removed chip or "Not now" leaves nothing. Its
     * chip is kept across a reclaimed process, as the words are.
     */
    val composer =
        MaterialComposer(store, viewModelScope, Visit(), capacity = 1, restored = material, onSaved = { material = it })

    fun on(visit: Int) = answer.takeIf { it.visit == visit } ?: UploadAnswer(visit)

    fun dismiss(visit: Int) {
        if (work != null) return
        work = UploadWork.Dismissing
        update(visit) { it.copy(saveFailed = false) }
        viewModelScope.launch {
            when (store.dismissUploadRequest(goalId)) {
                is WriteOutcome.Done -> {
                    update(visit) { it.copy(dismissed = true) }
                }

                WriteOutcome.Obsolete -> {}

                else -> {
                    update(visit) { it.copy(saveFailed = true) }
                }
            }
            work = null
        }
    }

    fun addFile(
        visit: Int,
        request: ResearchUploadRequest,
        file: PickedFile,
        preview: String?,
    ) {
        addedOn = visit
        update(visit) { it.copy(attachFailure = null, unreadable = null) }
        composer.addFile(file, request.language, preview)
    }

    fun paste(
        visit: Int,
        request: ResearchUploadRequest,
        material: PastedMaterial,
        canUpload: Boolean,
    ): Boolean {
        addedOn = visit
        return composer.pasteOverWords(words, material, hasAccount = true, canUpload = canUpload, language = request.language)
    }

    fun remove(key: String) = composer.remove(key)

    /** The box's one piece answers the ask: its chip once registered, or the words as text. */
    fun send(
        visit: Int,
        request: ResearchUploadRequest,
    ) {
        val typed = words.text.trim().toString()
        if (work != null || composer.isAdding || (composer.chips.isEmpty() && typed.isEmpty())) return
        work = UploadWork.Sending
        addedOn = visit
        update(visit) { it.copy(attachFailure = null, unreadable = null, sent = null, saveFailed = false) }
        viewModelScope.launch {
            when (val attached = material(request, typed)) {
                is WriteOutcome.Done if attached.value.readStatus == SourceReadStatus.UNREADABLE -> {
                    update(visit) { it.copy(unreadable = attached.value.title) }
                }

                is WriteOutcome.Done -> {
                    answerWith(visit, request, attached.value)
                }

                WriteOutcome.Obsolete, null -> {}

                else -> {
                    update(visit) { it.copy(attachFailure = attached) }
                }
            }
            work = null
        }
    }

    /** What answers the ask; null when a chip couldn't be registered, which the box says itself. */
    private suspend fun material(
        request: ResearchUploadRequest,
        typed: String,
    ): WriteOutcome<AttachedSource>? {
        if (composer.chips.isEmpty()) return store.attachText(typed, request.language)
        if (!composer.registerHeld(request.language)) return null
        return composer.chips.firstNotNullOfOrNull { it.source }?.let { WriteOutcome.Done(it) }
    }

    private suspend fun answerWith(
        visit: Int,
        request: ResearchUploadRequest,
        source: AttachedSource,
    ) {
        when (val answered = store.answerUploadRequest(goalId, listOf(source.id))) {
            is WriteOutcome.Done -> {
                words.clearText()
                composer.clear()
                update(visit) { it.copy(answered = request, sent = source) }
            }

            WriteOutcome.Obsolete -> {}

            WriteOutcome.Refused(Refusal.AlreadyRead) -> {
                update(visit) { it.copy(attachFailure = answered) }
            }

            WriteOutcome.Refused(Refusal.UploadUnreadable) -> {
                update(visit) { it.copy(unreadable = source.title) }
            }

            else -> {
                update(visit) { it.copy(saveFailed = true) }
            }
        }
    }

    override fun onCleared() = composer.close()

    /** A save that ends after the learner left Learn belongs to no visit they can see. */
    private fun update(
        visit: Int,
        change: (UploadAnswer) -> UploadAnswer,
    ) {
        if (visit < answer.visit) return
        answer = change(on(visit))
    }
}
