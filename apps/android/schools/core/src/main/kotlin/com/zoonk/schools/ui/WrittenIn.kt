package com.zoonk.schools.ui

import android.text.TextUtils
import android.view.View
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import java.util.Locale

/** Words in whatever language they were written, read in that language and starting on its own side, whichever the screen's is. */
fun TextStyle.writtenIn(language: String): TextStyle {
    val fromTheRight = TextUtils.getLayoutDirectionFromLocale(Locale.forLanguageTag(language)) == View.LAYOUT_DIRECTION_RTL
    return copy(
        localeList = LocaleList(language),
        textAlign = TextAlign.Start,
        textDirection = if (fromTheRight) TextDirection.Rtl else TextDirection.Ltr,
    )
}
