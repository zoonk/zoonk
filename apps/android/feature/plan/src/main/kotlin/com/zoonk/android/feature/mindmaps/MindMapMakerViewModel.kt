package com.zoonk.android.feature.mindmaps

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.start.MaterialBox
import com.zoonk.api.models.OnboardingMissions
import kotlinx.coroutines.launch
import java.util.UUID

/** The most material one map is made from, as the API takes it. */
internal const val MAX_MAP_SOURCES = 5

/**
 * The mind map maker's box ([MaterialBox]) and asking for the map, which is a model call only from the learner's tap.
 */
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

    val box = MaterialBox(material, handle, key = "map", viewModelScope, visit, capacity = MAX_MAP_SOURCES, send = ::ask)

    var isRetrying by mutableStateOf(false)
        private set

    /** An ask whose answer never came: sending the same words and material again keeps its key, so it makes one map. */
    private var unanswered: MapAsk? = null

    /** A Try again whose answer never came, by the map it retried: pressing again keeps its key, so it makes one request. */
    private var unansweredRetry: Pair<UUID, UUID>? = null

    private val missing = visit.outcome<UUID>()

    /** Whether the file the failed map [id] came from is gone, so the box takes its words to add the file again. */
    fun materialMissing(id: UUID) = missing.value == id

    /**
     * A new key for each new ask: the same tap sent twice makes one map, and so does sending the same box again after an
     * answer that never came.
     */
    private suspend fun ask(
        words: String,
        sourceIds: List<String>,
        language: String,
    ) {
        refused.clear()
        val started = visit.number
        val ask =
            unanswered?.takeIf { it.words == words && it.sourceIds == sourceIds }
                ?: MapAsk(UUID.randomUUID(), words, sourceIds)
        unanswered = ask
        val asked = maps.request(ask.key, language, words.ifEmpty { null }, sourceIds.map(UUID::fromString))
        if (asked != MindMapAsked.Unreachable) unanswered = null
        when (asked) {
            is MindMapAsked.Made -> {
                box.clear()
                made.send(started, MadeMap(asked.map.id, asked.missions))
            }

            is MindMapAsked.MaterialGone -> {
                box.markGone(asked.sourceIds)
                refused.send(started, asked)
            }

            is MindMapAsked.Refused, MindMapAsked.Unreachable -> {
                refused.send(started, asked)
            }

            null -> {}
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
        if (isRetrying || box.isSending) return
        isRetrying = true
        refused.clear()
        val started = visit.number
        val key = unansweredRetry?.takeIf { it.first == id }?.second ?: UUID.randomUUID()
        unansweredRetry = id to key
        viewModelScope.launch {
            val asked = maps.retry(id, key)
            isRetrying = false
            if (asked != MindMapAsked.Unreachable) unansweredRetry = null
            when (asked) {
                // The same map drawn again shows where it is; another opens at its own address.
                is MindMapAsked.Made -> {
                    if (asked.map.id != id) made.send(started, MadeMap(asked.map.id, asked.missions))
                }

                is MindMapAsked.MaterialGone -> {
                    words?.let(box::prefill)
                    missing.send(started, id)
                }

                is MindMapAsked.Refused, MindMapAsked.Unreachable -> {
                    refused.send(started, asked)
                }

                null -> {}
            }
        }
    }

    override fun onCleared() = box.close()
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
