package com.zoonk.android.feature.player

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.ui.components.Limit
import java.time.ZoneId

fun timeZone(): String = ZoneId.systemDefault().id

/** The API's refusals main's access screens tell apart; null for anything worth retrying. */
fun ApiException.toLessonRefusal(): LessonRefusal? =
    when {
        error == ApiError.NotFound -> LessonRefusal.NotFound
        else -> Limit.of(this)?.let(LessonRefusal::Limited)
    }
