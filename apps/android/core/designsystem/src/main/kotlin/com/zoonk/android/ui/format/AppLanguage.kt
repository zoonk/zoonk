package com.zoonk.android.ui.format

import android.app.LocaleManager
import android.content.Context
import android.os.Build
import android.os.LocaleList
import androidx.annotation.RequiresApi

/** Shows the app in [language], one of Zoonk's, as Android's own setting for the app does; the activity starts again in it. */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
fun Context.showAppIn(language: String) {
    getSystemService(LocaleManager::class.java).applicationLocales = LocaleList(formattingLocale(language))
}
