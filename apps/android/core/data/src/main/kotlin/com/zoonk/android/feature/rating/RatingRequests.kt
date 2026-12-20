package com.zoonk.android.feature.rating

import android.app.Activity
import android.content.SharedPreferences
import androidx.core.content.edit
import com.google.android.play.core.review.ReviewManagerFactory
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.tasks.await
import java.time.LocalDate
import java.util.concurrent.TimeUnit
import kotlin.coroutines.cancellation.CancellationException

/**
 * When the app asks the store for a rating, as this device remembers it: after a lesson finished on a second day of
 * lessons, then again only for a new version and [QUIET_DAYS] after the last ask. The store decides whether its card
 * shows, so this only says when to ask.
 */
data class RatingAsk(
    /** The learner's calendar day of the first lesson finished on this device. */
    val firstLessonDay: String? = null,
    val askedAt: Long? = null,
    val askedVersion: String? = null,
) {
    /** This record after a lesson finished on [day], and whether to ask once it closes. */
    fun lessonFinished(
        day: LocalDate,
        now: Long,
        version: String,
    ): Pair<RatingAsk, Boolean> {
        val first = firstLessonDay ?: return copy(firstLessonDay = day.toString()) to false
        val due =
            first != day.toString() &&
                (askedAt == null || (askedVersion != version && now - askedAt >= TimeUnit.DAYS.toMillis(QUIET_DAYS)))
        return this to due
    }

    fun asked(
        now: Long,
        version: String,
    ) = copy(askedAt = now, askedVersion = version)

    companion object {
        const val QUIET_DAYS = 120L
    }
}

/**
 * Whether a lesson finished since the app opened makes it time to ask Google Play for a rating ([RatingAsk]), kept on
 * this device. The window asks once that lesson's task has closed.
 */
class RatingRequests(
    private val preferences: SharedPreferences,
    private val version: String,
    private val today: () -> LocalDate = LocalDate::now,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private val due = MutableStateFlow(false)

    val isDue: StateFlow<Boolean> = due.asStateFlow()

    fun lessonFinished() {
        val (ask, isDue) = read().lessonFinished(today(), now(), version)
        write(ask)
        if (isDue) due.value = true
    }

    /** Play shows its card over [activity], or nothing when it decides not to. */
    suspend fun ask(activity: Activity) {
        write(read().asked(now(), version))
        due.value = false
        val manager = ReviewManagerFactory.create(activity)
        try {
            manager.launchReviewFlow(activity, manager.requestReviewFlow().await()).await()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Play couldn't ask, such as on a device without the Play Store: the learner sees nothing either way.
        }
    }

    private fun read() =
        RatingAsk(
            firstLessonDay = preferences.getString(FIRST_LESSON_DAY, null),
            askedAt = preferences.getLong(ASKED_AT, 0).takeIf { it > 0 },
            askedVersion = preferences.getString(ASKED_VERSION, null),
        )

    private fun write(ask: RatingAsk) {
        preferences.edit {
            putString(FIRST_LESSON_DAY, ask.firstLessonDay)
            if (ask.askedAt != null) putLong(ASKED_AT, ask.askedAt) else remove(ASKED_AT)
            putString(ASKED_VERSION, ask.askedVersion)
        }
    }

    companion object {
        const val FILE = "rating"
        private const val FIRST_LESSON_DAY = "firstLessonDay"
        private const val ASKED_AT = "askedAt"
        private const val ASKED_VERSION = "askedVersion"
    }
}
