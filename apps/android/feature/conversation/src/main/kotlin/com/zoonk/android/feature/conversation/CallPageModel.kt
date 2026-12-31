package com.zoonk.android.feature.conversation

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.ui.VisitOf
import com.zoonk.api.models.CallPreparation
import com.zoonk.api.models.LanguageCheckpointCall
import com.zoonk.api.models.LanguageConversationIntro
import com.zoonk.api.models.UnitCalls
import kotlinx.coroutines.launch
import java.util.UUID

internal data class OpenedCall(
    val conversationId: UUID,
    val startWith: Boolean?,
    val expected: LanguageConversationIntro,
)

internal class CallPageModel(
    source: CallPreparation,
    private val store: ConversationStore,
    /** What the learner can pick from while they choose what to talk about. */
    val topics: Resource<UnitCalls>? = null,
) : ViewModel() {
    var source by mutableStateOf(source)
        private set

    val checkpoint = source.blockId?.let(store::checkpointCall)
    var page by mutableStateOf(store.page(source))
        private set

    var opened by mutableStateOf<OpenedCall?>(null)
        private set

    var busy by mutableStateOf(false)
        private set
    var refusal by mutableStateOf<CallStart?>(null)
        private set

    val writing =
        store.writingWaits.create(
            when (source.kind) {
                CallPreparation.Kind.EXAM_SPEAKING -> GenerationKind.ExamSpeaking
                CallPreparation.Kind.SPEAKING_MOCK -> GenerationKind.SpeakingMock
                else -> GenerationKind.ConversationCall
            },
            viewModelScope,
        )

    val permission = CallPermission()
    val visit =
        Visit {
            permission.clear()
            busy = false
            writing.clear()
            val ready =
                page.state.value.value
                    ?.conversationId
            if (checkpoint == null && opened == null && ready == null) page.invalidate()
            refusal = null
            opened = opened?.copy(startWith = null)
        }

    fun changeLength() {
        refusal = null
    }

    fun prepare(input: CallPreparation = source) {
        if (busy) return
        busy = true
        refusal = null
        val asked = visit.number
        viewModelScope.launch {
            val response = store.prepare(input)
            if (asked != visit.number) return@launch
            if (input.scenarioId != source.scenarioId && (response is CallStart.Writing || response == CallStart.Prepared)) {
                source = input.copy(situation = null)
                page = store.page(source)
            }
            when (response) {
                CallStart.PlusRequired -> {
                    if (checkpoint == null) page.update { it.copy(plusRequired = true) } else refusal = response
                    busy = false
                }

                is CallStart.Writing -> {
                    writing.answered(response.generationId) { reread(asked) }
                }

                CallStart.Prepared -> {
                    reread(asked)
                }

                CallStart.Changed -> {
                    reread(asked)
                }

                else -> {
                    refusal = response
                    busy = false
                }
            }
        }
    }

    private fun reread(asked: Int) {
        if (asked != visit.number) return
        viewModelScope.launch {
            val resource = checkpoint ?: page
            resource.refresh()
            if (asked != visit.number) return@launch
            if (resource.freshState.value is LoadState.Failed) refusal = CallStart.Failed
            writing.clear()
            busy = false
        }
    }

    fun call(
        microphone: Boolean,
        shown: LanguageConversationIntro,
        minutes: Long = shown.minutes,
    ) {
        if (busy) return
        val block = source.blockId
        val preview = if (block == null) page.state.value.value else null
        val checkpointIntro = (checkpoint?.state?.value?.value as? LanguageCheckpointCall.LanguageCheckpointCallIntroValue)?.value?.intro
        if (shown != (checkpointIntro ?: preview?.intro)) return
        val request =
            when {
                block != null -> {
                    CallRequest.Checkpoint(block)
                }

                source.kind == CallPreparation.Kind.PRACTICE -> {
                    CallRequest.Practice(source.chapterId ?: return, source.goalId, minutes, preview?.previewId ?: return)
                }

                source.kind == CallPreparation.Kind.PERSONAL -> {
                    CallRequest.Personal(source.goalId ?: return, source.scenarioId ?: return, minutes)
                }

                else -> {
                    return
                }
            }
        busy = true
        refusal = null
        val asked = visit.number
        viewModelScope.launch {
            val response = store.start(request)
            if (asked != visit.number) return@launch
            when (response) {
                is CallStart.Started -> opened = OpenedCall(response.conversationId, microphone, shown.copy(minutes = minutes))
                CallStart.Changed -> return@launch reread(asked)
                else -> refusal = response
            }
            busy = false
        }
    }
}

@Composable
internal fun CallVisit(visit: Visit) {
    VisitOf(visit)
    val activity = LocalActivity.current
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) {
        if (activity?.isChangingConfigurations != true) visit.end()
    }
}
