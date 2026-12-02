package com.zoonk.android.feature.exam

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.activities.hashSeed
import com.zoonk.android.ui.components.Subject
import com.zoonk.android.ui.components.colors
import com.zoonk.android.ui.components.glyphScale

/** Hues far apart on the wheel, so an exam's areas read as different colors. */
private val AREA_SUBJECTS =
    listOf(
        Subject.Languages,
        Subject.General,
        Subject.Geography,
        Subject.Health,
        Subject.Business,
        Subject.Math,
        Subject.History,
        Subject.Tech,
    )

/**
 * Main's `getAreaSubjects`: an exam's areas carry no course subject, so each takes a hue from its
 * name, the same area the same dot on every page. Two that would share one take the next free hue,
 * in the order given.
 */
fun areaSubjects(names: List<String>): Map<String, Subject> {
    val taken = mutableSetOf<Int>()
    return names.distinct().associateWith { name ->
        val preferred = (hashSeed(name) % AREA_SUBJECTS.size).toInt()
        val hue = AREA_SUBJECTS.indices.map { (preferred + it) % AREA_SUBJECTS.size }.firstOrNull { it !in taken } ?: preferred
        taken += hue
        AREA_SUBJECTS[hue]
    }
}

/** An exam area's dot, beside its name, growing with the text as every mark does. */
@Composable
fun AreaDot(
    subject: Subject,
    modifier: Modifier = Modifier,
) {
    val color = subject.colors.color
    Canvas(modifier.size(10.dp * glyphScale())) { drawCircle(color) }
}
