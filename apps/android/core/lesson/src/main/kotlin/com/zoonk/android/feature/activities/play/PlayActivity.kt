package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.activities.ActivityRenderer

val playRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { props ->
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                props.score?.parts?.forEach { part -> Text(part.title ?: part.key) }
            }
        },
    )
