package com.zoonk.android.data

import android.content.Context
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.LearnerSummaryBuddy
import kotlinx.serialization.Serializable

/**
 * The buddy the tab drew last, kept for the account that holds the session, so a launch draws the
 * learner's own buddy before their summary arrives, as Apple does: nothing in the tab changes when it
 * comes. Signing out or another account signing in forgets it.
 */
class BuddyTabMemory(
    private val storage: Storage,
) {
    interface Storage {
        fun read(): String?

        fun write(value: String?)
    }

    @Serializable
    private data class Owner(
        val accountId: String,
        val buddy: LearnerSummaryBuddy,
    )

    private var owner: Owner? = storage.read()?.let(::decode)

    /** While the stored session is restored, the buddy of whoever held it last. */
    fun shown(session: SessionState): LearnerSummaryBuddy? =
        when (session) {
            SessionState.Restoring -> {
                owner?.buddy
            }

            is SessionState.SignedIn -> {
                owner
                    ?.takeIf {
                        it.accountId ==
                            session.account.user.id
                                .toString()
                    }?.buddy
            }

            else -> {
                null
            }
        }

    fun follow(
        session: SessionState,
        summary: LoadState<LearnerSummary>,
    ) {
        when (session) {
            is SessionState.SignedOut -> {
                save(null)
            }

            is SessionState.SignedIn -> {
                val accountId =
                    session.account.user.id
                        .toString()
                val loaded = (summary as? LoadState.Loaded)?.value?.takeIf { it.identity.userId.toString() == accountId }
                when {
                    loaded != null -> save(Owner(accountId, loaded.buddy))
                    owner?.accountId != accountId -> save(null)
                }
            }

            else -> {}
        }
    }

    private fun save(next: Owner?) {
        if (next == owner) return
        owner = next
        storage.write(next?.let { ApiJson.encodeToString(Owner.serializer(), it) })
    }

    private fun decode(value: String): Owner? =
        try {
            ApiJson.decodeFromString(Owner.serializer(), value)
        } catch (_: IllegalArgumentException) {
            null
        }
}

class PreferencesBuddyTabStorage(
    context: Context,
) : BuddyTabMemory.Storage {
    private val preferences = context.getSharedPreferences("buddy_tab", Context.MODE_PRIVATE)

    override fun read(): String? = preferences.getString(KEY, null)

    override fun write(value: String?) {
        preferences.edit().apply { if (value == null) remove(KEY) else putString(KEY, value) }.apply()
    }

    private companion object {
        const val KEY = "last_owner"
    }
}
