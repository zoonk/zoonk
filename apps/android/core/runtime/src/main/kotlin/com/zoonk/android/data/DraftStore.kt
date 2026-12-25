package com.zoonk.android.data

import android.content.Context
import androidx.datastore.core.CorruptionException
import androidx.datastore.core.DataStore
import androidx.datastore.core.DataStoreFactory
import androidx.datastore.core.Serializer
import androidx.datastore.core.handlers.ReplaceFileCorruptionHandler
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.ConcurrentHashMap
import kotlin.coroutines.cancellation.CancellationException
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds

@Serializable
data class LearnerDrafts(
    val entries: Map<String, JsonElement> = emptyMap(),
)

/** [moveFrom] is a guest whose drafts move into [next]'s; [forget] is an account nobody can sign in to again. */
data class DraftsChange(
    val next: String?,
    val moveFrom: String? = null,
    val forget: String? = null,
)

/**
 * Keeps each account's file on device until it's forgotten, so signing in again finds the drafts, as
 * main and Apple keep unsent work, and writes it on [io]. A handle stays bound to the account whose
 * session opened it, so a late save from one learner never reaches the next.
 */
class DraftStore internal constructor(
    private val directory: File,
    private val scope: CoroutineScope,
    private val io: CoroutineDispatcher,
    private val debounce: Duration = DRAFT_DEBOUNCE,
    private val serializer: Serializer<LearnerDrafts>,
) {
    // Datastore's Serializer stays out of the public constructor: modules that use this one don't see datastore.
    constructor(
        directory: File,
        scope: CoroutineScope,
        io: CoroutineDispatcher = Dispatchers.IO,
        debounce: Duration = DRAFT_DEBOUNCE,
    ) : this(directory, scope, io, debounce, LearnerDraftsSerializer)

    /** Sealed on this device, for an app whose phone goes from one person to the next. */
    constructor(
        context: Context,
        directory: File,
        seal: SealedFile.Seal,
        scope: CoroutineScope,
    ) : this(directory, scope, Dispatchers.IO, DRAFT_DEBOUNCE, SealedSerializer(context, seal, LearnerDraftsSerializer))

    private val lock = Mutex()
    private var current: AccountDrafts? = null
    private val refused = ConcurrentHashMap.newKeySet<String>()

    /** The disk refused a draft, so its words are only on their screen until a later save lands. */
    val hasUnsaved: Boolean get() = refused.isNotEmpty()

    fun <T> open(
        session: AuthenticatedSession,
        key: String,
        serializer: KSerializer<T>,
    ): DraftHandle<T> = DraftHandle(this, session.accountId, key, serializer)

    /**
     * Runs [transition] under the lock handles wait on, then switches files: the same account keeps
     * its handles, the previous account's pending saves land in its file, a guest's upgrade leaves the
     * guest's file to the account, and a forgotten account's files are deleted.
     */
    suspend fun follow(transition: suspend () -> DraftsChange?) {
        lock.withLock {
            val change = transition() ?: return
            val previous = current
            val switching = previous?.accountId != change.next
            if (!switching && change.forget == null) return
            // [transition] already published the session, so a caller cancelled now must not leave it without drafts.
            withContext(NonCancellable) {
                if (switching) {
                    current = null
                    previous?.close(flush = previous.accountId != change.forget)
                }
                withContext(io) {
                    directory.mkdirs()
                    if (change.next != null && change.moveFrom != null) {
                        File(directory, fileName(change.moveFrom)).renameTo(
                            File(
                                directory,
                                leftPrefix(change.next) + fileName(change.moveFrom),
                            ),
                        )
                    }
                    change.forget?.let { forgotten -> (leftTo(forgotten) + File(directory, fileName(forgotten))).forEach { it.delete() } }
                }
                if (switching) current = change.next?.let { next -> AccountDrafts(next).also { it.takeInGuests() } }
            }
        }
    }

    internal suspend fun drafts(accountId: String): AccountDrafts? = lock.withLock { current?.takeIf { it.accountId == accountId } }

    internal fun launch(block: suspend CoroutineScope.() -> Unit) = scope.launch(block = block)

    private fun fileName(accountId: String) = "$accountId.json"

    /** Before a guest's file name, once its drafts are [accountId]'s but aren't in the account's file yet. */
    private fun leftPrefix(accountId: String) = "$accountId.from."

    private fun leftTo(accountId: String): List<File> =
        directory.listFiles { file -> file.name.startsWith(leftPrefix(accountId)) }.orEmpty().toList()

    private fun read(file: File): LearnerDrafts? =
        try {
            file.takeIf { it.exists() }?.let { json.decodeFromString(LearnerDrafts.serializer(), it.readText()) }
        } catch (e: SerializationException) {
            null
        }

    internal inner class AccountDrafts(
        val accountId: String,
    ) {
        private val job = SupervisorJob(scope.coroutineContext[Job])
        private val sessionScope = CoroutineScope(scope.coroutineContext + job)
        private val pending = ConcurrentHashMap<String, PendingSave>()

        // Checked again inside updateData: a write queued before handover must not land after it.
        @Volatile
        private var owner: String? = accountId

        private val store: DataStore<LearnerDrafts> =
            DataStoreFactory.create(
                serializer = serializer,
                corruptionHandler = ReplaceFileCorruptionHandler { LearnerDrafts() },
                scope = CoroutineScope(job + io),
                produceFile = { File(directory, fileName(accountId)) },
            )

        /** What guests left to this account that its file doesn't hold yet: shown at once, and moved in by the next write that lands. */
        @Volatile
        private var left = emptyMap<String, JsonElement>()
        private var leftFiles = emptyList<File>()
        private val writing = Mutex()

        // A closed DataStore's flow throws its scope's cancellation.
        val data: Flow<LearnerDrafts> =
            flow { if (owner == accountId) emitAll(store.data.map { LearnerDrafts(it.entries + left) }) else emit(LearnerDrafts()) }
                .catch { if (owner == accountId) throw it else emit(LearnerDrafts()) }

        suspend fun takeInGuests() {
            withContext(io) {
                leftTo(accountId).forEach { file ->
                    val guest = file.name.removePrefix(leftPrefix(accountId)).removeSuffix(fileName(""))
                    try {
                        // Lesson checks stay separate until the lesson confirms which runs moved with this guest.
                        left +=
                            read(file)?.entries.orEmpty().mapKeys { (key, _) ->
                                if (key.startsWith("player.unsent.")) "guest.$guest.$key" else key
                            }
                        leftFiles += file
                    } catch (e: IOException) {
                        // Read again the next time the account opens.
                    }
                }
            }
            if (leftFiles.isEmpty()) return
            try {
                update { it }
            } catch (e: IOException) {
                // A full disk keeps the guests' files.
            }
        }

        /** Changes the account's file, moving in what guests left first, so the change wins over it. */
        private suspend fun update(change: (LearnerDrafts) -> LearnerDrafts) =
            writing.withLock {
                // The file shows its new value as soon as it's written, so what it takes in stops being shown on top of it first.
                val taken = left
                left = emptyMap()
                try {
                    // DataStore runs updateData's transform in its caller's context, which would make a
                    // write wait for a busy main thread.
                    withContext(io) {
                        store.updateData { drafts -> if (owner == accountId) change(LearnerDrafts(drafts.entries + taken)) else drafts }
                        if (owner == accountId) leftFiles.forEach { it.delete() }
                    }
                    leftFiles = emptyList()
                } catch (e: Exception) {
                    // Refused by the disk or cancelled, it waits for the next write.
                    left = taken
                    throw e
                }
            }

        suspend fun write(
            key: String,
            entry: JsonElement?,
            matches: (JsonElement?) -> Boolean = { true },
        ) {
            if (owner != accountId) return
            try {
                update { drafts ->
                    when {
                        !matches(drafts.entries[key]) -> drafts
                        entry == null -> LearnerDrafts(drafts.entries - key)
                        else -> LearnerDrafts(drafts.entries + (key to entry))
                    }
                }
                refused -= key
            } catch (e: CancellationException) {
                // A closed file drops the write; only the caller's own cancellation propagates.
                currentCoroutineContext().ensureActive()
            } catch (e: IOException) {
                // A disk that refuses a draft leaves it on screen for a later save; it never crashes the app.
                if (entry == null) refused -= key else refused += key
            }
        }

        fun writeLater(
            key: String,
            entry: JsonElement,
        ) {
            if (owner != accountId) return
            val save = PendingSave(key, entry)
            pending.put(key, save)?.job?.cancel()
            save.job.start()
        }

        fun cancelPending(key: String) {
            pending.remove(key)?.job?.cancel()
        }

        suspend fun flush(key: String? = null) {
            val saves = if (key == null) pending.values.toList() else listOfNotNull(pending[key])
            saves.forEach { it.land() }
        }

        suspend fun close(flush: Boolean) {
            if (flush) flush()
            owner = null
            job.cancelAndJoin()
            pending.clear()
            refused.clear()
        }

        /** Only its own job writes it, so a flush that's cancelled while waiting for it can't drop it. */
        private inner class PendingSave(
            val key: String,
            val entry: JsonElement,
        ) {
            private val asked = CompletableDeferred<Unit>()

            val job =
                sessionScope.launch(start = CoroutineStart.LAZY) {
                    withTimeoutOrNull(debounce) { asked.await() }
                    write(key, entry)
                    pending.remove(key, this@PendingSave)
                }

            suspend fun land() {
                asked.complete(Unit)
                job.join()
            }
        }
    }

    internal object LearnerDraftsSerializer : Serializer<LearnerDrafts> {
        override val defaultValue = LearnerDrafts()

        override suspend fun readFrom(input: InputStream): LearnerDrafts =
            try {
                json.decodeFromString(LearnerDrafts.serializer(), input.readBytes().decodeToString())
            } catch (e: SerializationException) {
                throw CorruptionException("Unreadable drafts", e)
            }

        override suspend fun writeTo(
            t: LearnerDrafts,
            output: OutputStream,
        ) {
            output.write(json.encodeToString(LearnerDrafts.serializer(), t).encodeToByteArray())
        }
    }

    private companion object {
        val json = Json { ignoreUnknownKeys = true }
    }
}

private val DRAFT_DEBOUNCE = 500.milliseconds
