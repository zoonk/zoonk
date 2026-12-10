package com.zoonk.android.feature.mindmaps

import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.io.OutputStream
import java.util.UUID

/** What the learner did to their map that the screen follows: its link to share, the link stopped, a write that didn't, the map gone. */
sealed interface OwnMapOutcome {
    /** The address to hand on: a public map's page, or a private map's link. */
    data class Shared(
        val shareCode: String?,
        val slug: String?,
    ) : OwnMapOutcome

    data object StoppedSharing : OwnMapOutcome

    data object Deleted : OwnMapOutcome

    /** The [write] that didn't go through, so the screen says which. */
    data class Failed(
        val write: OwnMapWrite,
    ) : OwnMapOutcome
}

enum class OwnMapWrite { Share, StopSharing, Delete }

/**
 * One of the learner's maps, for the session that opened it: sharing it, stopping sharing, deleting it and saving its
 * picture, each only from a tap, each said on the visit that asked.
 */
class OwnMindMapViewModel(
    private val store: OwnMindMapStore,
    pictures: MindMapStore,
    private val session: AuthenticatedSession,
    private val id: UUID,
    private val currentSession: () -> AuthenticatedSession?,
    files: (Uri) -> OutputStream? = { null },
    io: CoroutineDispatcher = Dispatchers.IO,
    encode: (ByteArray) -> ByteArray? = ::pngOf,
) : ViewModel() {
    val visit = Visit(onEnd = { isSharing = false })

    val outcome = visit.outcome<OwnMapOutcome>()

    /** The share sheet of a private map, open over the map. */
    var isSharing by mutableStateOf(false)
        private set

    var busy by mutableStateOf(false)
        private set

    private val saves =
        MapPictureSaves(
            viewModelScope,
            visit,
            { url -> pictures.picture(session, url) },
            { currentSession() == session },
            files,
            io,
            encode,
        )

    val pictureSaved get() = saves.saved

    fun savePicture(
        url: String,
        to: Uri,
    ) = saves.save(url, to)

    /** A public map's address is shared at once; a private map's link opens its sheet, making the link first if it has none. */
    fun share(
        isPublic: Boolean,
        shareCode: String?,
    ) {
        if (!isPublic && shareCode != null) {
            isSharing = true
            return
        }
        if (busy) return
        busy = true
        val started = visit.number
        viewModelScope.launch {
            when (val result = store.share(id)) {
                is MutationResult.Done -> {
                    if (isPublic) {
                        outcome.send(started, OwnMapOutcome.Shared(result.value.shareCode, result.value.slug))
                    } else {
                        isSharing =
                            true
                    }
                }

                is MutationResult.Failed -> {
                    outcome.send(started, OwnMapOutcome.Failed(OwnMapWrite.Share))
                }

                MutationResult.Obsolete -> {}
            }
            busy = false
        }
    }

    fun closeShare() {
        isSharing = false
    }

    /** The link stops opening at once; the sheet closes once the server says so. */
    fun stopSharing() {
        if (busy) return
        busy = true
        val started = visit.number
        viewModelScope.launch {
            when (store.stopSharing(id)) {
                is MutationResult.Done -> {
                    isSharing = false
                    outcome.send(started, OwnMapOutcome.StoppedSharing)
                }

                is MutationResult.Failed -> {
                    outcome.send(started, OwnMapOutcome.Failed(OwnMapWrite.StopSharing))
                }

                MutationResult.Obsolete -> {}
            }
            busy = false
        }
    }

    fun delete() {
        if (busy) return
        busy = true
        val started = visit.number
        viewModelScope.launch {
            when (store.delete(id)) {
                is MutationResult.Done -> {
                    outcome.send(started, OwnMapOutcome.Deleted)
                }

                is MutationResult.Failed -> {
                    outcome.send(started, OwnMapOutcome.Failed(OwnMapWrite.Delete))
                }

                MutationResult.Obsolete -> {}
            }
            busy = false
        }
    }
}
