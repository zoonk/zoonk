package com.zoonk.android.feature.reminders

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.perform
import com.zoonk.api.models.PushPlatform
import com.zoonk.api.models.StudyReminder
import com.zoonk.api.models.StudyReminderOfferClaim
import com.zoonk.api.models.StudyReminderPhone
import com.zoonk.api.models.StudyReminderPushPhone
import com.zoonk.api.models.StudyReminderUpdate
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable

interface StudyReminderApi {
    suspend fun reminder(session: AuthenticatedSession): StudyReminder

    suspend fun update(
        session: AuthenticatedSession,
        update: StudyReminderUpdate,
    ): StudyReminder

    /** False when the offer was already shown somewhere else. */
    suspend fun claimOffer(
        session: AuthenticatedSession,
        claim: StudyReminderOfferClaim,
    ): Boolean

    suspend fun selectPhone(
        session: AuthenticatedSession,
        phone: StudyReminderPhone,
    ): StudyReminder
}

class LiveStudyReminderApi(
    private val api: ApiClients,
) : StudyReminderApi {
    override suspend fun reminder(session: AuthenticatedSession): StudyReminder =
        perform { api.clients(session).account.getCurrentUserStudyReminder() }.reminder

    override suspend fun update(
        session: AuthenticatedSession,
        update: StudyReminderUpdate,
    ): StudyReminder = perform { api.clients(session).account.updateCurrentUserStudyReminder(update) }.reminder

    override suspend fun claimOffer(
        session: AuthenticatedSession,
        claim: StudyReminderOfferClaim,
    ): Boolean = perform { api.clients(session).account.claimCurrentUserStudyReminderOffer(claim) }.claimed

    override suspend fun selectPhone(
        session: AuthenticatedSession,
        phone: StudyReminderPhone,
    ): StudyReminder = perform { api.clients(session).account.selectCurrentUserStudyReminderPhone(phone) }.reminder
}

/** Where this installation gets pushes: FCM's token for it, once push was set up here. */
interface PushAddress {
    /** The token the server last took for this installation; null before that. */
    val token: String?

    /** The phone's name, as the learner knows it. */
    val label: String

    /** Sets up push here and returns FCM's token now; null when it can't (no Firebase configuration, offline). */
    suspend fun register(): String?

    /** The server took [token] for this installation. */
    suspend fun save(token: String)
}

/**
 * Push a learner asked for on this phone. FCM's token can take minutes on a bad network, so the request waits in the
 * learner's drafts, across launches, until the server has it.
 */
@Serializable
data class PushRequest(
    /** When a time was asked for too. */
    val time: String? = null,
    /** False when push only moves to this phone, on or off as it was. */
    val turnsOn: Boolean = true,
)

/**
 * One reminder a day, by email and by push to one phone. Every write sends the app's [language] and
 * writes only for the learner who asked for it.
 */
class StudyReminderStore(
    private val api: StudyReminderApi,
    private val cache: AppCache,
    private val push: PushAddress,
    private val sessions: SessionSource,
    private val drafts: DraftStore,
    private val language: () -> String,
) {
    val reminder: Resource<StudyReminder> =
        cache.resource(Audience.SignedIn, DOMAINS) { session -> session?.let { shown(it, api.reminder(it)) } }

    /** Who a learner's tap writes for, from the tap on, since asking Android can take a while. */
    val learner: AuthenticatedSession? get() = sessions.current

    private val settings = Mutex()
    private val finishing = Mutex()

    /** An empty token is this phone's while FCM's is on its way. */
    fun isThisPhone(reminder: StudyReminder): Boolean =
        reminder.push.phone
            ?.token
            .let { it == "" || (it != null && it == push.token) }

    suspend fun claimOffer(): MutationResult<Boolean> =
        cache.mutate(invalidating = setOf(DataDomain.StudyReminder)) { session ->
            val locale = StudyReminderOfferClaim.Locale.entries.firstOrNull { it.value == language() } ?: StudyReminderOfferClaim.Locale.EN
            api.claimOffer(session, StudyReminderOfferClaim(locale))
        }

    /** Changes only what it's given. Settings go out one at a time, in the order they were made. */
    suspend fun update(
        time: String? = null,
        emailOn: Boolean? = null,
        pushOn: Boolean? = null,
        learner: AuthenticatedSession? = this.learner,
    ): MutationResult<StudyReminder> =
        cache.save {
            settings.withLock {
                learner?.let(::request)?.let { request ->
                    if (pushOn == false) request.remove()
                    if (time != null) request.value.first()?.let { request.save(it.copy(time = time)) }
                }
                patch(learner, time = time, emailOn = emailOn, pushOn = pushOn)
            }
        }

    /** Push goes to this phone from now on; whether it's on doesn't change. Ask for notifications first. */
    suspend fun useThisPhone(learner: AuthenticatedSession? = this.learner) = ask(learner, PushRequest(turnsOn = false))

    /** "Remind me": this phone, then push on at [time]. Ask for notifications first. */
    suspend fun turnOnPush(
        time: String? = null,
        learner: AuthenticatedSession? = this.learner,
    ) = ask(learner, PushRequest(time))

    /** Keeps what was asked and shows it; [finishPush] gives it to the server, which nobody waits for. */
    private suspend fun ask(
        learner: AuthenticatedSession?,
        asked: PushRequest,
    ) = cache.save {
        if (learner == null || sessions.current != learner) return@save
        settings.withLock { request(learner).save(asked) }
        reminder.update { asked.shownOn(it) }
        cache.scope.launch { finishPush() }
        Unit
    }

    /**
     * Gives the server what was asked for on this phone, once FCM has its token. What doesn't get there stays for the
     * next time the app opens, comes back or gets a connection. The token can take minutes, so what to send is read
     * after it: by then the learner may have signed up, signed out, or turned push off.
     */
    suspend fun finishPush() =
        finishing.withLock {
            if (asked() == null) return@withLock
            val token = push.register() ?: return@withLock
            while (true) {
                val learner = sessions.current ?: break
                val request = request(learner)
                val asked = request.value.first() ?: break
                if (!send(learner, request, asked, token) && sessions.current == learner) break
            }
        }

    /** False when it has to wait for another try. */
    private suspend fun send(
        learner: AuthenticatedSession,
        request: DraftHandle<PushRequest>,
        asked: PushRequest,
        token: String,
    ): Boolean {
        if (save(learner, shows = null) { session -> api.selectPhone(session, phone(token)) } !is MutationResult.Done) return false
        push.save(token)
        return settings.withLock {
            val isWanted = request.value.first() == asked
            if (isWanted && asked.turnsOn && patch(learner, time = asked.time, pushOn = true, shows = null) !is MutationResult.Done) {
                return@withLock false
            }
            if (isWanted) request.remove()
            true
        }
    }

    private suspend fun asked(): PushRequest? = sessions.current?.let { request(it).value.first() }

    private fun request(learner: AuthenticatedSession) = drafts.open(learner, "reminders.push", PushRequest.serializer())

    /** With what's still on its way to the server, so every screen shows what was asked. */
    private suspend fun shown(
        learner: AuthenticatedSession,
        reminder: StudyReminder,
    ): StudyReminder = request(learner).value.first()?.shownOn(reminder) ?: reminder

    private fun PushRequest.shownOn(reminder: StudyReminder) =
        reminder.copy(
            push =
                reminder.push.copy(
                    on = turnsOn || reminder.push.on,
                    phone = StudyReminderPushPhone(push.label, PushPlatform.ANDROID, push.token.orEmpty()),
                ),
            time = time ?: reminder.time,
        )

    /**
     * FCM gave this installation [token]: when the token it replaced is the learner's phone, the new one
     * takes its place. The old one stays this installation's until the server has the new one, so a
     * failed upload is tried again (on FCM's next callback or [reconcile]).
     */
    suspend fun follow(token: String) {
        val previous = push.token ?: return
        if (previous == token) return
        val followed =
            cache.mutate(
                invalidating = setOf(DataDomain.StudyReminder),
                replacing = { saved: StudyReminder? -> listOfNotNull(saved?.let(reminder::replacing)) },
                shows = null,
            ) { session ->
                if (api
                        .reminder(session)
                        .push.phone
                        ?.token == previous
                ) {
                    api.selectPhone(session, phone(token))
                } else {
                    null
                }
            }
        if (followed is MutationResult.Done) push.save(token)
    }

    /** After the stored session is back: a token that changed while the app was closed, or didn't upload, follows now. */
    suspend fun reconcile() {
        if (push.token == null) return
        push.register()?.let { follow(it) }
    }

    private fun phone(token: String): StudyReminderPhone {
        val locale = StudyReminderPhone.Locale.entries.firstOrNull { it.value == language() } ?: StudyReminderPhone.Locale.EN
        return StudyReminderPhone(push.label.take(MAX_LABEL_LENGTH), locale, PushPlatform.ANDROID, token)
    }

    private suspend fun patch(
        learner: AuthenticatedSession?,
        time: String? = null,
        emailOn: Boolean? = null,
        pushOn: Boolean? = null,
        shows: ShownFailure? = ShownFailure.ChangeNotSaved,
    ): MutationResult<StudyReminder> =
        save(learner, shows) { session ->
            val locale = StudyReminderUpdate.Locale.entries.firstOrNull { it.value == language() } ?: StudyReminderUpdate.Locale.EN
            api.update(session, StudyReminderUpdate(locale, emailOn = emailOn, pushOn = pushOn, time = time))
        }

    /** Another learner since [learner] asked gets nothing written. */
    private suspend fun save(
        learner: AuthenticatedSession?,
        shows: ShownFailure?,
        write: suspend (AuthenticatedSession) -> StudyReminder,
    ): MutationResult<StudyReminder> {
        if (learner == null || sessions.current != learner) return MutationResult.Obsolete
        return cache.mutate(
            invalidating = setOf(DataDomain.StudyReminder),
            replacing = { listOf(reminder.replacing(it)) },
            shows = shows,
        ) { shown(it, write(it)) }
    }

    companion object {
        /** What the read is built from: the reminder, the active goal's zone and study time, and the email. */
        private val DOMAINS = setOf(DataDomain.StudyReminder, DataDomain.Goals, DataDomain.LearningProfile, DataDomain.UserProgress)

        private const val MAX_LABEL_LENGTH = 100
    }
}
