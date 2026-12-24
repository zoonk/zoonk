package com.zoonk.schools.ui

import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextDirection

/** Words in whatever language they were written, read in that language and from its own side. */
fun TextStyle.writtenIn(language: String): TextStyle = copy(localeList = LocaleList(language), textDirection = TextDirection.Content)
