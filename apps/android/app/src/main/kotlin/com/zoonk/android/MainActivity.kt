package com.zoonk.android

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import android.view.KeyEvent
import android.view.KeyboardShortcutGroup
import android.view.Menu
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.annotation.VisibleForTesting
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.zoonk.android.app.ZoonkApp
import com.zoonk.android.app.ZoonkApplication
import com.zoonk.android.app.openInBrowser
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.shownLocale
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.AccountFailure
import com.zoonk.android.feature.account.accountFailure
import com.zoonk.android.feature.reminders.reminderGoalId
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ScreenKeys
import com.zoonk.android.ui.components.keyboardShortcutGroups
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val screenKeys = ScreenKeys(showShortcuts = ::requestShowKeyboardShortcuts)
    private var pendingLink by mutableStateOf<AppRoute?>(null)

    // The camera, a photo, a file or a sign-in the learner went out for, which comes back to what they were doing.
    private var isAwaitingResult = false

    // A device language Zoonk lacks stays first in Android's configuration while the strings fall back
    // to English, so dates, language names and plurals would follow that language inside English copy.
    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(newBase)
        applyOverrideConfiguration(Configuration().apply { setLocale(newBase.resources.configuration.shownLocale()) })
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        // A recreation in this process (a rotation or a resize) already opened its link, and so did a
        // return from Recents, which hands back the original intent. Only a new launch after a restart
        // brings a link to open over the restored stacks.
        val fromHistory = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        if (!fromHistory && (savedInstanceState == null || !createdInThisProcess)) {
            openLink(intent)
            openReminder(intent)
        }
        createdInThisProcess = true

        val container = (application as ZoonkApplication).container
        handleAppleLink(intent)

        setContent {
            ZoonkTheme {
                screenKeys.Host {
                    ZoonkApp(
                        app = container,
                        link = pendingLink,
                        onLinkOpened = { pendingLink = null },
                        isAwaitingResult = { isAwaitingResult },
                    )
                }
            }
        }
    }

    // Activity exposes this override. Lint sees the restricted androidx.core base class that implements it.
    @SuppressLint("RestrictedApi")
    override fun dispatchKeyEvent(event: KeyEvent): Boolean = screenKeys.dispatch(event) || super.dispatchKeyEvent(event)

    override fun onProvideKeyboardShortcuts(
        data: MutableList<KeyboardShortcutGroup>,
        menu: Menu?,
        deviceId: Int,
    ) {
        super.onProvideKeyboardShortcuts(data, menu, deviceId)
        data += keyboardShortcutGroups(this)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleAppleLink(intent)
        openLink(intent)
        openReminder(intent)
    }

    // The result launchers every screen uses start their activities here.
    @Suppress("OVERRIDE_DEPRECATION", "DEPRECATION")
    override fun startActivityForResult(
        intent: Intent,
        requestCode: Int,
        options: Bundle?,
    ) {
        super.startActivityForResult(intent, requestCode, options)
        // `startActivity` comes through here too, with a negative code.
        if (requestCode >= 0) isAwaitingResult = true
    }

    override fun onResume() {
        super.onResume()
        // Android hands a result over before it resumes the activity.
        isAwaitingResult = false
    }

    override fun onStart() {
        super.onStart()
        (application as ZoonkApplication).container.push.opened()
    }

    /** A web page the app has no screen for opens in the browser, so a link is never answered with nothing. */
    private fun openLink(intent: Intent) {
        if (intent.action != Intent.ACTION_VIEW) return
        val url = intent.dataString ?: return
        val route = AppLink.parse(url)
        when {
            route != null -> pendingLink = route
            AppLink.appleCallback(url) == null -> openInBrowser(this, url)
        }
    }

    /**
     * A tapped reminder opens Today on the goal it named, the learner's tap making it the active goal;
     * a switch that fails leaves Today on the active goal.
     */
    private fun openReminder(intent: Intent) {
        val goalId = intent.reminderGoalId() ?: return
        val app = (application as ZoonkApplication).container
        pendingLink = AppRoute.Today
        val active =
            app.learnerSummary.summary.state.value.value
                ?.activeGoalId
        if (active != goalId) app.scope.launch { app.switchGoal(goalId) }
    }

    /** The app may open on any page, so a sign-in that fails says so in a snackbar, as other account-wide work does. */
    private fun handleAppleLink(intent: Intent) {
        if (intent.action != Intent.ACTION_VIEW) return
        val callback = intent.dataString?.let(AppLink::appleCallback) ?: return
        val container = (application as ZoonkApplication).container
        container.scope.launch {
            val sessions = container.sessions
            sessions.restore()
            val result = sessions.completeAppleSignIn(callback)
            if (result !is SignInResult.Failed) return@launch
            val isOffline = accountFailure(result.error, result.code) == AccountFailure.Network
            container.snackbars.show(if (isOffline) R.string.account_failure_network else R.string.account_failure_sign_in)
        }
    }
}

/** Whether this process has created the activity before, unlike one Android started to restore it. */
@VisibleForTesting
internal var createdInThisProcess = false
