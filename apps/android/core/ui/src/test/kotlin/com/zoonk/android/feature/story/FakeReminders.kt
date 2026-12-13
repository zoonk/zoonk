package com.zoonk.android.feature.story

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.reminders.PushAddress
import com.zoonk.android.feature.reminders.StudyReminderApi
import com.zoonk.android.feature.reminders.StudyReminderStore
import com.zoonk.api.models.StudyReminder
import com.zoonk.api.models.StudyReminderEmail
import com.zoonk.api.models.StudyReminderOfferClaim
import com.zoonk.api.models.StudyReminderPhone
import com.zoonk.api.models.StudyReminderPush
import com.zoonk.api.models.StudyReminderUpdate
import kotlinx.coroutines.CoroutineScope

/** The learner's reminder on the server and this phone's push: it counts claims and keeps the times it was turned on for. */
internal class FakeReminders(
    private val save: suspend () -> Unit = {},
) : StudyReminderApi,
    PushAddress {
    var claims = 0
        private set
    val turnedOnAt = mutableListOf<String?>()
    private val reminder = StudyReminder(StudyReminderEmail("ana@zoonk.test", false), StudyReminderPush(false, null), false, "19:00", "UTC")

    fun store(scope: CoroutineScope): StudyReminderStore {
        val session = FakeSession(AuthenticatedSession("ana", "token", "local"))
        return StudyReminderStore(this, AppCache(session, scope), this, session) { "en" }
    }

    override suspend fun reminder(session: AuthenticatedSession) = reminder

    override suspend fun update(
        session: AuthenticatedSession,
        update: StudyReminderUpdate,
    ): StudyReminder {
        save()
        turnedOnAt += update.time
        return reminder
    }

    override suspend fun claimOffer(
        session: AuthenticatedSession,
        claim: StudyReminderOfferClaim,
    ): Boolean {
        claims++
        return true
    }

    override suspend fun selectPhone(
        session: AuthenticatedSession,
        phone: StudyReminderPhone,
    ) = reminder

    override val token: String? = null
    override val label = "Pixel 9"

    override suspend fun register() = "token"

    override suspend fun save(token: String) = Unit
}
