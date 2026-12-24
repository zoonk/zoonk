package com.zoonk.schools.app

import android.content.Context
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.PrivateImages
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.imageLoader
import com.zoonk.android.data.reachesLocalApi
import com.zoonk.schools.data.LiveSchoolSessionApi
import com.zoonk.schools.data.LiveTodayApi
import com.zoonk.schools.data.LiveWaysIn
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.SchoolsClients
import com.zoonk.schools.data.SealedPeople
import com.zoonk.schools.data.SecondStep
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.data.WaysIn
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrl

/** Everything that lives as long as the app, wired once. A session's end reaches each part that holds something of a person's. */
class SchoolsContainer(
    context: Context,
    apiBaseUrl: String,
) {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    val snackbars = AppSnackbars()
    val secondStep = SecondStep()
    private val accounts = ApiClients("$apiBaseUrl/v1/".toHttpUrl(), apiHttpClient { reachesLocalApi() })
    private val api = SchoolsClients(accounts.baseUrl, accounts.http, secondStep)
    val images = PrivateImages(api.baseUrl, imageLoader(context, api.http))

    val sessions: SchoolSessions =
        SchoolSessions(
            api = LiveSchoolSessionApi(api, accounts),
            file = SealedPeople(context),
            scope = scope,
            onChange = { cache.followSession() },
            onLeft = { images.forget(it) },
        )
    val cache = AppCache(sessions, scope)

    val waysIn: WaysIn = LiveWaysIn(api)
    val today = TodayStore(LiveTodayApi(api), cache)

    init {
        scope.launch {
            sessions.restore()
            ProcessLifecycleOwner
                .get()
                .lifecycle.currentStateFlow
                .map { it.isAtLeast(Lifecycle.State.STARTED) }
                .filter { it }
                .collect { sessions.askAgain() }
        }
    }
}
