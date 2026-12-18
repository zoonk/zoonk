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
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.start.KeptChip
import com.zoonk.android.feature.onboarding.start.MaterialComposer
import com.zoonk.api.models.OnboardingMissions
import kotlinx.coroutines.launch
import java.util.UUID

/** The most material one map is made from, as the API takes it. */
internal const val MAX_MAP_SOURCES = 5

/**
 * The mind map maker's box, the goal box's own: the words, the material picked, pasted or dropped into it, and asking
 * for the map, which is a model call only from the learner's tap. A guest adds material too, and what's past a guest's
 * bounds stays as a chip that says so and is never sent. The words and the material survive the process; what's on its
 * way doesn't, since a restore is a new visit.
 */
@OptIn(SavedStateHandleSaveableApi::class)
class MindMapMakerViewModel(
    private val maps: OwnMindMapStore,
    material: OnboardingStore,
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

    private var savedMaterial by handle.saved(key = "mapMaterial") { emptyList<KeptChip>() }

    val composer =
        MaterialComposer(
            material,
            viewModelScope,
            visit,
            capacity = MAX_MAP_SOURCES,
            restored = savedMaterial,
            onSaved = { savedMaterial = it },
        )

    /** Material the last ask found gone, marked until it's removed. */
    var gone by mutableStateOf(emptySet<String>())
        private set

    var isAsking by mutableStateOf(false)
        private set

    /** An ask whose answer never came: sending the same words and material again keeps its key, so it makes one map. */
    private var unanswered: MapAsk? = null

    /** A Try again whose answer never came, by the map it retried: pressing again keeps its key, so it makes one request. */
    private var unansweredRetry: Pair<UUID, UUID>? = null

    private val missing = visit.outcome<UUID>()

    /** Whether the file the failed map [id] came from is gone, so the box takes its words to add the file again. */
    fun materialMissing(id: UUID) = missing.value == id

    /** Words sent while material was still being added: they go once it's added, with it. */
    var held by mutableStateOf<String?>(null)
        private set

    /** The words the box starts with, as a map that wasn't made gives them back. */
    fun prefill(text: String) {
        if (words.text.isEmpty()) words.edit { replace(0, length, text) }
    }

    /** A paste the box doesn't keep as words; false leaves it there. */
    fun paste(
        pasted: PastedMaterial,
        canUpload: Boolean,
        language: String,
    ): Boolean = composer.paste(pasted, hasAccount = true, canUpload = canUpload && composer.uploadsOpen, language = language)

    /** [guest] catches a file over a guest's size before it's sent. */
    fun addFile(
        file: PickedFile,
        language: String,
        preview: String?,
        guest: Boolean,
    ) = composer.addFile(file, language, preview, guest)

    /** Pictures a keyboard sent or a drag dropped on the box, each with what shows it on its chip. */
    fun receivePictures(
        pictures: List<Pair<PickedFile, String?>>,
        canUpload: Boolean,
        language: String,
        guest: Boolean,
    ) {
        if (!canUpload || !composer.uploadsOpen) return
        pictures.forEach { (file, preview) -> addFile(file, language, preview, guest) }
    }

    /** A held text back in the words, on a line of its own after them; the sheet offers it only while both fit. */
    fun putBack(key: String) {
        val text = composer.takeText(key) ?: return
        words.edit {
            val typed = toString().trimEnd()
            replace(0, length, if (typed.isBlank()) text else "$typed\n$text")
        }
    }

    fun remove(key: String) {
        gone -= key
        composer.remove(key)
    }

    /**
     * One ask at a time, with a new key for each new ask: the same tap sent twice makes one map, and so does sending the
     * same box again after an answer that never came. Words sent while material is
     * being added wait for it; text held on the device is registered first, and when a piece can't be, nothing is sent
     * and the box says why.
     */
    fun make(language: String) {
        val typed = words.text.trim().toString()
        if (isAsking) return
        if (composer.isAdding) {
            held = typed
            return
        }
        held = null
        if (typed.isEmpty() && !composer.hasSendable) return
        isAsking = true
        refused.clear()
        val started = visit.number
        viewModelScope.launch {
            val sourceIds = if (composer.registerHeld(language)) composer.sourceIds.filterNot { it in gone } else null
            if (sourceIds == null || (sourceIds.isEmpty() && typed.isEmpty())) {
                isAsking = false
                return@launch
            }
            val ask =
                unanswered?.takeIf { it.words == typed && it.sourceIds == sourceIds }
                    ?: MapAsk(UUID.randomUUID(), typed, sourceIds)
            unanswered = ask
            val asked = maps.request(ask.key, language, typed.ifEmpty { null }, sourceIds.map(UUID::fromString))
            isAsking = false
            if (asked != MindMapAsked.Unreachable) unanswered = null
            when (asked) {
                is MindMapAsked.Made -> {
                    words.clearText()
                    composer.clear()
                    gone = emptySet()
                    made.send(started, MadeMap(asked.map.id, asked.missions))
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

    /**
     * A failed map's Try again: the learner's own request sent again, its files included, which the box can't hold. When
     * a file is no longer theirs, the box takes the map's [words], to add the file again.
     */
    fun retry(
        id: UUID,
        words: String?,
    ) {
        if (isAsking) return
        isAsking = true
        refused.clear()
        val started = visit.number
        val key = unansweredRetry?.takeIf { it.first == id }?.second ?: UUID.randomUUID()
        unansweredRetry = id to key
        viewModelScope.launch {
            val asked = maps.retry(id, key)
            isAsking = false
            if (asked != MindMapAsked.Unreachable) unansweredRetry = null
            when (asked) {
                // The same map drawn again shows where it is; another opens at its own address.
                is MindMapAsked.Made -> {
                    if (asked.map.id != id) made.send(started, MadeMap(asked.map.id, asked.missions))
                }

                is MindMapAsked.MaterialGone -> {
                    words?.let(::prefill)
                    missing.send(started, id)
                }

                is MindMapAsked.Refused, MindMapAsked.Unreachable -> {
                    refused.send(started, asked)
                }

                null -> {}
            }
        }
    }

    /** Words held while material was added go once it is; if it couldn't be, nothing is sent and the box says why. */
    fun sendHeld(language: String) {
        if (held == null || composer.isAdding) return
        if (composer.failure != null) {
            held = null
            return
        }
        make(language)
    }

    override fun onCleared() = composer.close()
}

private data class MapAsk(
    val key: UUID,
    val words: String,
    val sourceIds: List<String>,
)

/** A map the box asked for, for its screen to open; a class of its own so two asks for one map each open it. */
class MadeMap(
    val id: UUID,
    val missions: OnboardingMissions? = null,
)
