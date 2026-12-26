package com.zoonk.schools.app

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.zoonk.android.data.keepToShownLocale
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.schools.enter.SchoolLink

class MainActivity : ComponentActivity() {
    private var link by mutableStateOf<SchoolLink?>(null)

    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(newBase)
        keepToShownLocale(newBase)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // A recreated window already opened its link, and a return from Recents hands back the first one.
        val isFromHistory = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        if (savedInstanceState == null && !isFromHistory) link = intent.schoolLink()

        val container = (application as SchoolsApplication).container
        setContent { ZoonkTheme { SchoolsApp(container, link, onLinkOpened = { link = null }) } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.schoolLink()?.let { link = it }
    }

    /** Taken out of the intent once read, so nothing that lists this window's intent has what opens somebody's records. */
    private fun Intent.schoolLink(): SchoolLink? {
        val opened = if (action == Intent.ACTION_VIEW) dataString?.let(SchoolLink::parse) else null
        data = null
        return opened
    }
}
