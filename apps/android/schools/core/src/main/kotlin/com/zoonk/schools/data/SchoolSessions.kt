package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.android.data.SessionSource
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import java.io.IOException
import java.util.UUID

/** Somebody signed in on this phone: their token, who the school says they are and, for a child or a family, until when. */
@Serializable
data class PersonHere(
    val session: AuthenticatedSession,
    val who: WhoAmIOutput,
    val endsAtMillis: Long? = null,
) {
    val kind get() = who.kind
}

/**
 * Everybody signed in on this phone, sealed on its disk. A grown-up's one account opens every school they work at, and each
 * school's family has a session of its own, so a parent of two schools holds two.
 */
@Serializable
data class PeopleHere(
    val people: List<PersonHere> = emptyList(),
    /** The [AuthenticatedSession.localId] of whoever the screens are for. */
    val currentId: String? = null,
    val schoolId: String? = null,
    /** The codes of the classes that share this device, the last used first. Their students are never asked whose it is. */
    val classCodes: List<String> = emptyList(),
) {
    val current: PersonHere? get() = people.firstOrNull { it.session.localId == currentId }

    /** The school whose name is on the screens, one of [current]'s. */
    val school: WhoAmIOutputSchoolsInner?
        get() = current?.who?.schools?.let { all -> all.firstOrNull { it.id == schoolId } ?: all.firstOrNull() }

    /** Any of [current]'s, such as the one a class is in when the screens have another's name. */
    fun schoolOf(id: String): WhoAmIOutputSchoolsInner? = current?.who?.schools?.firstOrNull { it.id == id }

    /** Without our lessons a student has their test days and their marks. */
    val hasLessons: Boolean get() = school?.hasLessons ?: true
}

sealed interface SchoolSessionState {
    val classCodes: List<String> get() = emptyList()

    data object Restoring : SchoolSessionState

    data class SignedOut(
        override val classCodes: List<String>,
    ) : SchoolSessionState

    data class SignedIn(
        val here: PeopleHere,
        val person: PersonHere,
    ) : SchoolSessionState {
        override val classCodes get() = here.classCodes
    }
}

/** What a session needs from the API. */
interface SchoolSessionApi {
    /** Throws [ApiException]. */
    suspend fun whoAmI(session: AuthenticatedSession): WhoAmIOutput

    suspend fun leave(session: AuthenticatedSession)

    /** On every device. Throws [ApiException]. */
    suspend fun leaveEverywhere(session: AuthenticatedSession)
}

/** Where [PeopleHere] is kept. Everything throws [IOException]. */
interface PeopleHereFile {
    suspend fun read(): PeopleHere

    suspend fun write(here: PeopleHere)

    suspend fun delete()
}

/** The way in someone just passed. */
data class NewSession(
    val token: String,
    val kind: SessionKind,
    val endsAtMillis: Long? = null,
    /** The class whose device this is, which its next student isn't asked about. */
    val sharedByClass: String? = null,
)

/**
 * The only writer of who is signed in. [onLeft] runs on the main thread for each session that ends here, before anything draws
 * without it, so nothing of one person is left for the next: a phone goes from hand to hand in a classroom. Only what they did and
 * the school doesn't have yet stays, sealed, for them.
 *
 * Call it on the main thread.
 */
class SchoolSessions(
    private val api: SchoolSessionApi,
    private val file: PeopleHereFile,
    private val scope: CoroutineScope,
    private val onChange: () -> Unit,
    private val onLeft: (AuthenticatedSession) -> Unit,
    private val now: () -> Long = System::currentTimeMillis,
    private val newLocalId: () -> String = { UUID.randomUUID().toString() },
) : SessionSource {
    private val mutableState = MutableStateFlow<SchoolSessionState>(SchoolSessionState.Restoring)
    val state: StateFlow<SchoolSessionState> = mutableState.asStateFlow()

    private var here = PeopleHere()

    /** Whose sessions the disk has. Null while nobody knows, since a file that can't be read may hold anyone's. */
    private var onDisk: Set<AuthenticatedSession>? = null
    private val writing = Mutex()
    private var restored = false

    override val current: AuthenticatedSession? get() = (state.value as? SchoolSessionState.SignedIn)?.person?.session

    /** Everybody signed in on this phone, whoever's screens these are. */
    val accountsHere: Set<String> get() = here.people.mapTo(mutableSetOf()) { it.session.accountId }

    fun sessionOf(accountId: String): AuthenticatedSession? = here.people.firstOrNull { it.session.accountId == accountId }?.session

    /** Whoever was here opens at once, with no signal too. Whether the school still knows them is [askAgain]'s, as the app shows. */
    suspend fun restore() {
        if (restored) return
        restored = true
        val kept =
            writing.withLock {
                try {
                    file.read().also { onDisk = it.sessions }
                } catch (_: IOException) {
                    PeopleHere()
                }
            }
        // Someone may have signed in while the file was read.
        if (state.value != SchoolSessionState.Restoring) return
        publish(kept.withoutEnded())
    }

    /** On each opening of the app, the first one too: a session's last minute may have passed, or the school may have ended it. */
    fun askAgain() {
        if (state.value == SchoolSessionState.Restoring) return
        if (here.people.any(::hasEnded)) keep(here.withoutEnded())
        here.people.forEach { person -> scope.launch { refresh(person.session) } }
    }

    private suspend fun refresh(session: AuthenticatedSession) {
        val who =
            try {
                api.whoAmI(session)
            } catch (e: ApiException) {
                if (e.error == ApiError.Unauthorized) expire(session)
                return
            }
        val person = here.people.firstOrNull { it.session == session } ?: return
        if (person.who != who) keep(here.copy(people = here.people.map { if (it == person) it.copy(who = who) else it }))
    }

    /**
     * Opens the app for whoever [new] is, once the API says who that is. A child is alone on a device: theirs ends every other
     * session here. A family's joins the others, and an account takes the place of the last one.
     *
     * Throws [ApiException], and nothing changed. A session nobody opened, whoever asked for it having gone, is given back.
     */
    suspend fun open(new: NewSession) {
        val session = AuthenticatedSession(accountId = "", new.token, newLocalId(), new.kind)
        val who =
            try {
                api.whoAmI(session)
            } catch (e: Throwable) {
                tellLeft(session)
                throw e
            }
        // A clock a day ahead would end it at each return to the app, so there only the school's side ends it.
        val endsAt = new.endsAtMillis?.takeIf { it > now() }
        val person =
            PersonHere(
                session.copy(
                    // A child's and a family's session is one person's at one school.
                    accountId =
                        who.accountId ?: who.schools
                            .firstOrNull()
                            ?.personId
                            .orEmpty(),
                ),
                who,
                endsAt,
            )
        val (stay, gone) = here.people.partition { staysBeside(it, person) }
        gone.forEach { tellLeft(it.session) }
        keep(
            here.copy(
                people = stay + person,
                currentId = session.localId,
                schoolId = who.schools.firstOrNull()?.id,
                classCodes = (listOfNotNull(new.sharedByClass) + here.classCodes).distinct().take(MOST_CLASSES),
            ),
        )
    }

    /** The one signed in now joined a school, or was given a child: asks who they are before the screens go on. */
    suspend fun reread() {
        refresh(current ?: return)
    }

    /** Opens another school: one of the same person's, or another session's on this phone. */
    fun switchTo(
        person: PersonHere,
        schoolId: String,
    ) {
        if (person in here.people) keep(here.copy(currentId = person.session.localId, schoolId = schoolId))
    }

    override suspend fun expire(session: AuthenticatedSession) {
        if (here.people.any { it.session == session }) keep(here.without(session))
    }

    /**
     * Leaves at once, with no signal too: what the phone held is gone before anyone else has it. The server hears when it can,
     * and a child's or a family's session ends by itself.
     */
    fun signOut(session: AuthenticatedSession? = current) {
        session ?: return
        tellLeft(session)
        keep(here.without(session))
    }

    /** On a lost phone too. Throws [ApiException], and nobody left: what wasn't heard ended nothing there. */
    suspend fun signOutEverywhere(session: AuthenticatedSession) {
        api.leaveEverywhere(session)
        expire(session)
    }

    /** Before a student comes in, whose session is alone on a device. */
    fun endEveryone() = here.people.map { it.session }.forEach(::signOut)

    private fun tellLeft(session: AuthenticatedSession) {
        scope.launch {
            try {
                api.leave(session)
            } catch (_: ApiException) {
                // Its token is nowhere anymore.
            }
        }
    }

    private fun staysBeside(
        one: PersonHere,
        next: PersonHere,
    ): Boolean =
        one.kind != WhoAmIOutput.Kind.STUDENT &&
            next.kind != WhoAmIOutput.Kind.STUDENT &&
            (one.kind != next.kind || (next.kind == WhoAmIOutput.Kind.FAMILY && one.session.accountId != next.session.accountId))

    private fun hasEnded(person: PersonHere) = person.endsAtMillis?.let { it <= now() } ?: false

    private fun PeopleHere.withoutEnded() = people.filter(::hasEnded).fold(this) { rest, person -> rest.without(person.session) }

    private fun PeopleHere.without(session: AuthenticatedSession): PeopleHere {
        val rest = people.filter { it.session != session }
        return if (currentId != session.localId) {
            copy(people = rest)
        } else {
            copy(people = rest, currentId = rest.firstOrNull()?.session?.localId, schoolId = null)
        }
    }

    private fun keep(next: PeopleHere) {
        publish(next)
        scope.launch {
            writing.withLock {
                // The last word, whichever change gets here last.
                val last = here
                try {
                    file.write(last)
                    onDisk = last.sessions
                } catch (_: IOException) {
                    // In memory until the app closes. Whoever left can't be found there then, so everyone signs in again.
                    if (onDisk?.let(last.sessions::containsAll) != true) deleteFile()
                }
            }
        }
    }

    private suspend fun deleteFile() =
        try {
            file.delete()
            onDisk = emptySet()
        } catch (_: IOException) {
            // The next change tries again.
        }

    private val PeopleHere.sessions get() = people.mapTo(mutableSetOf()) { it.session }

    private fun publish(next: PeopleHere) {
        val left = here.people.map { it.session } - next.people.map { it.session }.toSet()
        val before = current
        here = next
        val person = next.current
        mutableState.value =
            if (person == null) {
                SchoolSessionState.SignedOut(next.classCodes)
            } else {
                SchoolSessionState.SignedIn(next, person)
            }
        left.forEach(onLeft)
        if (before != current) onChange()
    }

    private companion object {
        /** A tablet goes around a few classes, never a whole school's. */
        const val MOST_CLASSES = 8
    }
}
