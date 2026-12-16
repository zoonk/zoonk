package com.zoonk.android.feature.mindmaps

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.KeptRows
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.goalcontent.ChapterKey
import com.zoonk.api.models.SavedMindMap
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.OutputStream
import java.util.UUID

enum class PictureSave { Saved, Failed }

/** What making every chapter map at once got: on its way, or a server out of reach. */
enum class CreateAll { Pending, Unreachable }

/**
 * A screen's mind maps for one session: making one, or all of them, only from a tap, following one
 * while it's on its way (every 4 seconds while drawing, every 15 while its lessons are written,
 * giving up after three misses in a row; the server fails a run that stops reporting), saving a map
 * to study again, and saving a picture where the learner chose ([files] opens it, from the application's content
 * resolver).
 */
class MindMapViewModel(
    private val store: MindMapStore,
    private val session: AuthenticatedSession,
    private val goalId: UUID,
    private val currentSession: () -> AuthenticatedSession?,
    files: (Uri) -> OutputStream? = { null },
    io: CoroutineDispatcher = Dispatchers.IO,
    encode: (ByteArray) -> ByteArray? = ::pngOf,
) : ViewModel() {
    private val keptSaved = KeptRows<SavedMindMap, MindMapTarget> { it.target }

    /** This visit to the screen that saves: what its saves lead to is said only on it. */
    val visit = Visit(onEnd = keptSaved::clear)

    private val pictures =
        MapPictureSaves(store.pictureScope, visit, store::picture, currentSession, files, io, encode)

    /** Whether a picture was written where the learner chose, which the screen says in the app's snackbars. */
    val pictureSaved get() = pictures.saved

    private val locals = MutableStateFlow<Map<UUID, MindMapLocal>>(emptyMap())
    val requests: StateFlow<Map<UUID, MindMapLocal>> = locals.asStateFlow()

    private val all = MutableStateFlow<CreateAll?>(null)
    val createAll: StateFlow<CreateAll?> = all.asStateFlow()

    /** The read mark when Create all last failed: a list read started after it clears the failure. */
    @Volatile private var createAllFailedSince = Long.MAX_VALUE

    private val stopWatching =
        store.watchReads(goalId) { chapterIds, started, wholeList ->
            locals.update { current -> current.filterNot { (id, local) -> id in chapterIds && !local.pending && local.since < started } }
            if (wholeList && createAllFailedSince < started) all.compareAndSet(CreateAll.Unreachable, null)
        }

    private val mapSaves = store.saves(visit, goalId)

    /** A map's save that didn't, which the screen says in the app's snackbars. */
    val saveFailed get() = mapSaves.failed

    /** Each map that shows otherwise than the reads: a tap on its way, or one saved or removed on this visit. */
    val saves: StateFlow<Map<MindMapTarget, Boolean>> = mapSaves.states

    /** Shows [saved] at once and sends it; quick taps end on the last one, and a failure shows the reads again and says so. */
    fun save(
        target: MindMapTarget,
        saved: Boolean,
    ) {
        mapSaves.set(target, saved)
    }

    /** The saved maps as [served] lists them now, with each one saved or removed on this visit where it showed. */
    fun savedShown(
        served: List<SavedMindMap>,
        states: Map<MindMapTarget, Boolean>,
    ): List<SavedMindMap> = keptSaved.arrange(served) { it in states }

    /** Create all chapter maps: the list, read again, shows them on their way. */
    fun createAll() {
        if (all.value == CreateAll.Pending) return
        all.value = CreateAll.Pending
        viewModelScope.launch {
            val failed = store.createAll(goalId) == false
            if (failed) createAllFailedSince = store.readMark()
            all.value = if (failed) CreateAll.Unreachable else null
        }
    }

    /** Create and Try again. */
    fun create(chapterId: UUID) {
        if (locals.value[chapterId]?.pending == true) return
        locals.update { it + (chapterId to MindMapLocal(pending = true)) }

        viewModelScope.launch {
            val local =
                when (val created = store.create(ChapterKey(goalId, chapterId))) {
                    null, MindMapCreated.Read -> null
                    MindMapCreated.Unreachable -> MindMapLocal(unreachable = true, since = store.readMark())
                    is MindMapCreated.Refused -> MindMapLocal(limit = created.limit, subject = created.subject, since = store.readMark())
                }
            locals.update { if (local == null) it - chapterId else it + (chapterId to local) }
        }
    }

    /**
     * Runs while the screen shows the map on its way ([shown]): asks where the run stands, reads the
     * map again whenever the reads show otherwise, and ends once they show it ended. It never writes
     * what a status said, since an answer can land after a newer read (Plus bought meanwhile). A
     * status or a read that fails, or reads that still disagree, count as a miss; three in a row say
     * the server is out of reach.
     */
    suspend fun follow(
        chapterId: UUID,
        shown: MindMapShown,
    ) {
        val key = ChapterKey(goalId, chapterId)
        var waiting = shown
        var misses = 0

        while (true) {
            delay(waiting.pollEvery)
            val status = store.status(session, key)?.shown

            if (status != null && store.agrees(key, status)) {
                if (!status.onItsWay) return
                waiting = status
                misses = 0
            } else if (++misses >= MAX_MISSES) {
                locals.update { it + (chapterId to MindMapLocal(unreachable = true, since = store.readMark())) }
                return
            }
        }
    }

    /** Saves the picture at [url] where the learner picked, as a PNG ([MapPictureSaves]). */
    fun savePicture(
        url: String,
        to: Uri,
    ) = pictures.save(url, to)

    override fun onCleared() = stopWatching()

    private companion object {
        const val MAX_MISSES = 3
    }
}

/**
 * A map's picture saved where the learner picked ([files] opens it, from the application's content resolver), as a PNG
 * anything opens ([encode]). It writes only for the [session] that asked, read at the tap, and says nothing once it
 * ended; what it wrote is said only on the [visit] that asked, though the file is written after the screen went too.
 */
class MapPictureSaves(
    private val scope: CoroutineScope,
    private val visit: Visit,
    private val fetch: suspend (session: AuthenticatedSession?, url: String) -> ByteArray?,
    private val session: () -> AuthenticatedSession?,
    private val files: (Uri) -> OutputStream?,
    private val io: CoroutineDispatcher,
    private val encode: (ByteArray) -> ByteArray?,
) {
    /** Whether a picture was written where the learner chose, which the screen says in the app's snackbars. */
    val saved = visit.outcome<PictureSave>()

    fun save(
        url: String,
        to: Uri,
    ) {
        val started = visit.number
        val asked = session()
        val isCurrent = { session() == asked }
        scope.launch {
            val bytes = fetch(asked, url)
            if (!isCurrent()) return@launch
            val written = bytes != null && withContext(io) { isCurrent() && write(to, bytes) }
            if (isCurrent()) saved.send(started, if (written) PictureSave.Saved else PictureSave.Failed)
        }
    }

    private fun write(
        to: Uri,
        bytes: ByteArray,
    ): Boolean {
        val png = encode(bytes) ?: return false
        return try {
            files(to)?.use { it.write(png) } != null
        } catch (e: IOException) {
            false
        } catch (e: SecurityException) {
            false
        }
    }
}

/** The stored picture (WebP) as a PNG, which every app and every computer opens; null when it can't be read. */
fun pngOf(bytes: ByteArray): ByteArray? {
    val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
    return ByteArrayOutputStream().use { out ->
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        bitmap.recycle()
        out.toByteArray()
    }
}
