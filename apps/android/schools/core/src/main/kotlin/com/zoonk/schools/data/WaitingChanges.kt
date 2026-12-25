package com.zoonk.schools.data

import androidx.annotation.StringRes
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import java.io.IOException
import java.util.UUID

/** One thing somebody did that the school doesn't have yet. */
@Serializable
data class Waiting<T>(
    /** Its `Idempotency-Key`: the same however often it's sent, and another as soon as [content] says something else. */
    val key: String,
    val kind: String,
    /** What it's about, such as one class's attendance on one day. Said again, it takes the place of what waited there. */
    val place: String,
    val accountId: String,
    /** The class, for the words about what isn't sent yet. */
    val label: String,
    val saidAtMillis: Long,
    val content: T,
    /** Whether a try didn't get through, so it's only on this phone for now. */
    val wasTried: Boolean = false,
)

/** What the school did with one. */
sealed interface Sent<out T> {
    /** It has it, or its office does. */
    data object Saved : Sent<Nothing>

    /** It never will. */
    data object Refused : Sent<Nothing>

    /** Nothing yet. It goes again. */
    data object NotYet : Sent<Nothing>

    /** It stays here as [content], for its person to say something about first. */
    data class Asks<T>(
        val content: T,
    ) : Sent<T>
}

/** A kind of change a phone keeps until there's a signal. Each has a place in core's `late-changes`. */
abstract class WaitingKind<T : Any>(
    val name: String,
    val content: KSerializer<T>,
    /** What's said of one the school turned down, with its label. */
    @param:StringRes val refusedWords: Int,
) {
    /** False while it waits for an answer from its person. */
    open fun isReady(content: T): Boolean = true

    /** Throws [ApiException], which [WaitingChanges] reads as every kind's: only what one answers in its own way is caught here. */
    abstract suspend fun send(
        session: AuthenticatedSession,
        waiting: Waiting<T>,
    ): Sent<T>
}

/** One the school turned down. It waits, sealed, until its person has heard so: it may have been sent with the app closed. */
@Serializable
data class RefusedChange(
    val key: String,
    val kind: String,
    val accountId: String,
    val place: String,
    val label: String,
)

/**
 * Everything done with no signal, sealed on the phone until the school has it. In memory first, so a screen never waits for the
 * disk, and sent one at a time in the order it was said: a slow line carries one.
 *
 * Only the person who did it sees it or sends it. However they left, logging out too, it's theirs again when they're back within two
 * days, since a shared tablet with no signal may be logged out of before the school has a morning's attendance.
 *
 * Call it on the main thread, where [scope] runs.
 */
class WaitingChanges(
    kinds: List<WaitingKind<*>>,
    private val kept: KeptThings,
    private val sessions: SchoolSessions,
    private val scope: CoroutineScope,
    /** There's something to send, or there isn't anymore. */
    private val onWaiting: (Boolean) -> Unit,
    private val now: () -> Long = System::currentTimeMillis,
    private val newKey: () -> String = { UUID.randomUUID().toString() },
) {
    private val kinds = kinds.associateBy { it.name }
    private val all = MutableStateFlow<List<Waiting<*>>>(emptyList())
    private val mutableRefused = MutableStateFlow<List<RefusedChange>>(emptyList())
    private val loaded = CompletableDeferred<Unit>()
    private val writing = Mutex()
    private var sending: Deferred<Unit>? = null

    /** What waits here of whoever's screens these are. Another person signed in on the same phone has theirs sent, and never shown. */
    val waiting: Flow<List<Waiting<*>>> = combine(all, sessions.state) { _, _ -> listOwn() }.distinctUntilChanged()

    /** The ones of whoever's screens these are that the school turned down, until the screen has said so. Another person's wait for them. */
    val refused: Flow<List<RefusedChange>> =
        combine(mutableRefused, sessions.state) { all, _ -> all.filter { it.accountId == sessions.current?.accountId } }
            .distinctUntilChanged()

    @Suppress("UNCHECKED_CAST") // A kind's name is only ever put beside its own content.
    fun <T : Any> of(kind: WaitingKind<T>): Flow<List<Waiting<T>>> =
        waiting.map { list -> list.filter { it.kind == kind.name } as List<Waiting<T>> }.distinctUntilChanged()

    /** The same, once what an earlier run of the app left has been read. */
    suspend fun <T : Any> listOf(kind: WaitingKind<T>): List<Waiting<T>> {
        loaded.await()
        return of(kind).first()
    }

    fun listOwn(): List<Waiting<*>> = sessions.current?.let { leftBy(it.accountId) }.orEmpty()

    fun leftBy(accountId: String): List<Waiting<*>> = all.value.filter { it.accountId == accountId }

    @StringRes
    fun wordsOf(change: RefusedChange): Int = kinds.getValue(change.kind).refusedWords

    fun acknowledge(change: RefusedChange) {
        mutableRefused.value -= change
        onDisk { kept.forget(nameOf(change)) }
    }

    private fun nameOf(change: RefusedChange) = "$REFUSED${change.accountId}:${change.key}"

    /** Reads what an earlier run of the app left, once. */
    suspend fun load() {
        for (kind in kinds.values) {
            val left =
                try {
                    read(kind)
                } catch (_: IOException) {
                    // It stays on the disk for the next opening.
                    emptyList()
                }
            all.value += left
        }
        mutableRefused.value += readRefused()
        all.value = all.value.sortedBy { it.saidAtMillis }
        loaded.complete(Unit)
        if (all.value.isNotEmpty()) onWaiting(true)
    }

    private suspend fun readRefused(): List<RefusedChange> =
        try {
            kept.read(REFUSED, RefusedChange.serializer()).map { it.value }.filter { it.kind in kinds }
        } catch (_: IOException) {
            emptyList()
        }

    private suspend fun <T : Any> read(kind: WaitingKind<T>): List<Waiting<T>> =
        kept.read("${KeptThings.UNSENT}${kind.name}:", Waiting.serializer(kind.content)).map { it.value }

    /** Keeps what [session]'s person just said and sends it. [content] is given what still waited about the same thing. */
    fun <T : Any> put(
        kind: WaitingKind<T>,
        session: AuthenticatedSession,
        place: String,
        label: String,
        content: (before: Waiting<T>?) -> T,
    ) {
        scope.launch {
            loaded.await()
            @Suppress("UNCHECKED_CAST")
            val before = find(kind.name, session.accountId, place) as Waiting<T>?
            replace(
                Waiting(newKey(), kind.name, place, session.accountId, label, now(), content(before), before?.wasTried ?: false),
            )
            send()
        }
    }

    /** What waited about something that's over never gets there, and its person hears so once. False when nothing did. */
    fun turnDown(
        kind: WaitingKind<*>,
        isGone: (place: String) -> Boolean,
    ): Boolean {
        val gone = all.value.filter { it.kind == kind.name && isGone(it.place) }
        gone.firstOrNull()?.let(::noteRefused)
        gone.forEach(::remove)
        return gone.isNotEmpty()
    }

    private fun noteRefused(one: Waiting<*>) {
        val refused = RefusedChange(one.key, one.kind, one.accountId, one.place, one.label)
        mutableRefused.value += refused
        onDisk { kept.keep(nameOf(refused), refused.accountId, RefusedChange.serializer(), refused) }
    }

    val hasSomethingToSend: Boolean get() = all.value.any(::canGo)

    /** Sends everything that can go now, and returns once each was tried. Asked again meanwhile, it's the same round. */
    suspend fun sendAll() = send().await()

    fun send(): Deferred<Unit> = sending?.takeIf { it.isActive } ?: scope.async { sendEach() }.also { sending = it }

    private suspend fun sendEach() {
        loaded.await()
        sessions.state.first { it != SchoolSessionState.Restoring }
        val tried = mutableSetOf<String>()
        while (true) {
            // Read again each time: what was drawn from the list may have been said again since.
            val next = all.value.firstOrNull { it.key !in tried && canGo(it) } ?: break
            tried += next.key
            if (!sendOne(next)) break
        }
        if (!hasSomethingToSend) onWaiting(false)
    }

    private fun canGo(one: Waiting<*>) = one.accountId in sessions.accountsHere && isReady(kinds.getValue(one.kind), one)

    @Suppress("UNCHECKED_CAST")
    private fun <T : Any> isReady(
        kind: WaitingKind<T>,
        one: Waiting<*>,
    ) = kind.isReady(one.content as T)

    /** False when the line is down, for the others too. */
    private suspend fun sendOne(one: Waiting<*>): Boolean {
        val session = sessions.sessionOf(one.accountId) ?: return true
        val kind = kinds.getValue(one.kind)
        var isLineUp = true
        val sent =
            try {
                sendAs(kind, session, one)
            } catch (e: ApiException) {
                isLineUp = e.error != ApiError.Network
                if (e.error == ApiError.Unauthorized) sessions.expire(session)
                e.asSent()
            }
        // An answer to something said again since changes nothing.
        if (latest(one)?.key != one.key) return isLineUp
        when (sent) {
            Sent.Saved -> {
                remove(one)
            }

            Sent.Refused -> {
                noteRefused(one)
                remove(one)
            }

            Sent.NotYet -> {
                all.value = all.value.map { if (it.key == one.key) it.copyTried() else it }
            }

            is Sent.Asks<*> -> {
                replace(one.copyAsking(sent.content))
            }
        }
        return isLineUp
    }

    @Suppress("UNCHECKED_CAST")
    private suspend fun <T : Any> sendAs(
        kind: WaitingKind<T>,
        session: AuthenticatedSession,
        one: Waiting<*>,
    ): Sent<T> = kind.send(session, one as Waiting<T>)

    private fun <T> Waiting<T>.copyTried() = copy(wasTried = true)

    @Suppress("UNCHECKED_CAST")
    private fun <T> Waiting<T>.copyAsking(content: Any?) = copy(key = newKey(), content = content as T, wasTried = false)

    private fun find(
        kind: String,
        accountId: String,
        place: String,
    ) = all.value.firstOrNull { it.kind == kind && it.accountId == accountId && it.place == place }

    private fun latest(one: Waiting<*>) = find(one.kind, one.accountId, one.place)

    private fun replace(next: Waiting<*>) {
        val before = latest(next)
        all.value = all.value.filter { it != before } + next
        onWaiting(true)
        write(next)
    }

    private fun remove(one: Waiting<*>) {
        all.value = all.value.filter { it.key != one.key }
        write(one)
    }

    /** Puts on the disk what waits about the same thing as [one] when its turn comes, which is the last thing said. */
    private fun write(one: Waiting<*>) =
        onDisk {
            val name = "${KeptThings.UNSENT}${one.kind}:${one.accountId}:${one.place}"
            val latest = latest(one)
            if (latest == null) kept.forget(name) else keep(name, kinds.getValue(one.kind), latest)
        }

    @Suppress("UNCHECKED_CAST")
    private suspend fun <T : Any> keep(
        name: String,
        kind: WaitingKind<T>,
        one: Waiting<*>,
    ) = kept.keep(name, one.accountId, Waiting.serializer(kind.content), one as Waiting<T>)

    private fun onDisk(write: suspend () -> Unit) {
        scope.launch {
            writing.withLock {
                try {
                    write()
                } catch (_: IOException) {
                    // A phone with no room left still sends it from memory.
                }
            }
        }
    }

    private companion object {
        /** It stays when its person logs out, as the work did. No kind of change has this name. */
        const val REFUSED = "${KeptThings.UNSENT}refused:"
    }
}

/** What a refusal says of any kind of change. */
internal fun ApiException.asSent(): Sent<Nothing> =
    when {
        isHeld -> Sent.Saved

        // Somebody else is signed in where it went, or the server couldn't answer. Nothing is wrong with the change.
        reason == "otherPerson" || error == ApiError.Unauthorized || error == ApiError.Network -> Sent.NotYet

        error == ApiError.NotFound || status in REFUSALS -> Sent.Refused

        else -> Sent.NotYet
    }

/** It doesn't fit, the school's plan is over, or it can't be done as things are now. */
private val REFUSALS = setOf(400, 402, 409)
