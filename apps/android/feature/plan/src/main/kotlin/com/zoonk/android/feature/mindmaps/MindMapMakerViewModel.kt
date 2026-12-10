package com.zoonk.android.feature.mindmaps

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.runtime.getValue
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
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.canAttachMaterial
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.UUID

/** The most material one map is made from, as the API takes it. */
internal const val MAX_MAP_SOURCES = 5

/**
 * The mind map maker's box: the words, the material attached to them, and asking for the map, which is a model call
 * only from the learner's tap. The words and the material survive the process; what's on its way doesn't, since a
 * restore is a new visit.
 */
@OptIn(SavedStateHandleSaveableApi::class)
class MindMapMakerViewModel(
    private val maps: OwnMindMapStore,
    private val material: OnboardingStore,
    handle: SavedStateHandle,
) : ViewModel() {
    /** This visit to the box's screen: the map it asked for opens, or its refusal shows, only on it. */
    val visit = Visit()

    /** The map asked for, for the screen to open. */
    val made = visit.outcome<MadeMap>()

    private val refused = visit.outcome<MindMapAsked>()

    /** Why the last ask made no map, on this visit. */
    val refusal get() = refused.value

    val words = handle.saveable(key = "mapWords", saver = TextFieldState.Saver) { TextFieldState() }

    private var savedAttached by handle.saved(key = "mapMaterial") { emptyList<AttachedSource>() }

    var attached by mutableStateOf(savedAttached)
        private set

    /** Attached material the last ask found gone, marked until it's removed. */
    var gone by mutableStateOf(emptySet<String>())
        private set

    var isAttachOpen by mutableStateOf(false)
        private set

    var isAttaching by mutableStateOf(false)
        private set

    private val attachFailed = visit.outcome<WriteOutcome<*>>()

    /** The last attach attempt that didn't add anything, on this visit. */
    val attachFailure get() = attachFailed.value

    var isAsking by mutableStateOf(false)
        private set

    /** Words sent while material was still being added: they go once it's added, with it. */
    var held by mutableStateOf<String?>(null)
        private set

    val canAttach: Boolean get() = !isAttaching && attachFailure.canAttachMaterial(Instant.now())

    val materialFull: Boolean get() = attached.size >= MAX_MAP_SOURCES

    /** The words the box starts with, as a map that wasn't made gives them back. */
    fun prefill(text: String) {
        if (words.text.isEmpty()) words.edit { replace(0, length, text) }
    }

    fun toggleAttach() {
        isAttachOpen = !isAttachOpen
        if (canAttach) attachFailed.clear()
    }

    fun remove(id: String) {
        gone -= id
        keepAttached(attached.filterNot { it.id == id })
    }

    fun attachFile(
        file: PickedFile,
        language: String,
    ) = attach { material.attachFile(file, language) }

    fun attachText(
        text: String,
        language: String,
    ) = attach { material.attachText(text, language) }

    fun attachLink(
        url: String,
        language: String,
    ) = attach { material.attachLink(url, language) }

    private fun attach(add: suspend () -> WriteOutcome<AttachedSource>) {
        if (!canAttach || materialFull) return
        isAttaching = true
        attachFailed.clear()
        val started = visit.number
        viewModelScope.launch {
            when (val outcome = add()) {
                is WriteOutcome.Done -> {
                    isAttachOpen = false
                    gone -= outcome.value.id
                    keepAttached(attached.filterNot { it.id == outcome.value.id } + outcome.value)
                }

                WriteOutcome.Obsolete -> {
                    held = null
                }

                else -> {
                    held = null
                    attachFailed.send(started, outcome)
                }
            }
            isAttaching = false
        }
    }

    /** One ask at a time, with a new key each time: the same tap sent twice makes one map. */
    fun make(language: String) {
        val typed = words.text.trim().toString()
        if (isAsking || (typed.isEmpty() && attached.isEmpty())) return
        if (isAttaching) {
            held = typed
            return
        }
        held = null
        isAsking = true
        refused.clear()
        val started = visit.number
        viewModelScope.launch {
            val asked = maps.request(UUID.randomUUID(), language, typed.ifEmpty { null }, attached.map { UUID.fromString(it.id) })
            isAsking = false
            when (asked) {
                is MindMapAsked.Made -> {
                    words.clearText()
                    keepAttached(emptyList())
                    isAttachOpen = false
                    made.send(started, MadeMap(asked.map.id))
                }

                is MindMapAsked.MaterialGone -> {
                    gone = asked.sourceIds
                    refused.send(started, asked)
                }

                is MindMapAsked.Refused, MindMapAsked.Unreachable -> {
                    refused.send(started, asked)
                }

                null -> {}
            }
        }
    }

    private fun keepAttached(value: List<AttachedSource>) {
        attached = value
        savedAttached = value
    }
}

/** A map the box asked for, for its screen to open; a class of its own so two asks for one map each open it. */
class MadeMap(
    val id: UUID,
)
