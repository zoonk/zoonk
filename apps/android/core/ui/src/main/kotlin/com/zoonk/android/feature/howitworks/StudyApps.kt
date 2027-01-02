package com.zoonk.android.feature.howitworks

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import com.zoonk.android.R
import com.zoonk.android.feature.player.drawing.isDark

/** What our subscription stands in for is named by what each app does, never by a product or its price: both age. */
private class StudyApp(
    @param:DrawableRes val icon: Int,
    val color: Color,
    /** Null on the folder's third row, which our card lies over. */
    @param:StringRes val name: Int? = null,
)

/** The apps someone studies with, in a phone's folder. */
@Composable
internal fun AppFolder() {
    Drawn(FOLDER_SCALE) {
        Column(
            Modifier
                .background(MaterialTheme.colorScheme.surfaceContainerLow.copy(alpha = 0.42f), RoundedCornerShape(2.4.em))
                .padding(1.5.em),
            verticalArrangement = Arrangement.spacedBy(1.0.em),
        ) {
            APPS.chunked(3).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(0.5.em)) {
                    row.forEach { app ->
                        Column(
                            Modifier.width(5.4.em),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(0.5.em),
                        ) {
                            Box(
                                Modifier.size(5.0.em).background(app.color, RoundedCornerShape(1.3.em)),
                                contentAlignment = Alignment.Center,
                            ) { CardIcon(app.icon, 2.6, Color.White) }
                            app.name?.let {
                                Text(
                                    stringResource(it),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    style = drawnText(0.85, FontWeight.Medium, line = 1.06),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

/** The one app beside a folder of them: its icon, its name and the same jobs, in our color. */
@Composable
internal fun OneAppCard() {
    val blue = if (isDark()) Color(0xFF86A8FF) else Color(0xFF2050FB)
    Drawn(APP_SCALE) {
        Column(Modifier.fillMaxWidth().padding(1.5.em)) {
            Row(horizontalArrangement = Arrangement.spacedBy(1.25.em), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(5.5.em).background(Brush.linearGradient(ICON_BLUES), RoundedCornerShape(1.3.em)),
                    contentAlignment = Alignment.Center,
                ) {
                    Canvas(Modifier.size(3.5.em)) {
                        scale(size.width / MARK_BOX, pivot = Offset.Zero) {
                            drawPath(Brain, Color.White)
                            drawPath(Bolt, ICON_BLUES[1])
                        }
                    }
                }
                Text(NAME, style = drawnText(2.0, FontWeight.SemiBold, line = 2.5))
            }
            Box(
                Modifier
                    .padding(top = 1.5.em, bottom = 1.25.em)
                    .fillMaxWidth()
                    .height(0.1.em)
                    .background(MaterialTheme.colorScheme.outlineVariant),
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                APPS.forEach { CardIcon(it.icon, 2.3, blue) }
            }
        }
    }
}

/** The landing page has a whole field for these, so here they're drawn smaller. */
@Composable
private fun Drawn(
    scale: Float,
    content: @Composable () -> Unit,
) {
    val density = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(density.density * scale, fontScale = 1f), content)
}

private const val FOLDER_SCALE = 0.65f
private const val APP_SCALE = 0.67f
private const val NAME = "Zoonk"
private val ICON_BLUES = listOf(Color(0xFF133BF1), Color(0xFF2156FF), Color(0xFF3573F3))

private val APPS =
    listOf(
        StudyApp(R.drawable.ic_calendar_month, Color(0xFF3F93FA), R.string.how_it_works_app_planner),
        StudyApp(R.drawable.ic_layers, Color(0xFFA276EA), R.string.how_it_works_app_review),
        StudyApp(R.drawable.ic_checklist, Color(0xFF00B19F), R.string.how_it_works_app_quizzes),
        StudyApp(R.drawable.ic_chat_bubble, Color(0xFFDA60A8), R.string.how_it_works_app_chat),
        StudyApp(R.drawable.ic_translate, Color(0xFF24AF55), R.string.how_it_works_app_languages),
        StudyApp(R.drawable.ic_pencil_line, Color(0xFFE06B0D), R.string.how_it_works_app_essays),
        StudyApp(R.drawable.ic_timer, Color(0xFFE75E64)),
        StudyApp(R.drawable.ic_lan, Color(0xFF7C83F8)),
        StudyApp(R.drawable.ic_code, Color(0xFF009EE0)),
    )

/** Main's `ZoonkLogo`. */
private const val MARK_BOX = 1024f
private val Brain =
    mark(
        "M331.882 4.627C259.154 16.853 193.98 67.272 168.876 130.725c-6.31 15.95-12.526 40.912-14.05 56.416l-1.222 12.423-12.572 " +
            "3.9C87.59 220.045 39.77 264.927 17.725 319.19 7.047 345.48 3.087 362.402 1.822 387.16c-1.96 38.368 6.185 76.855 21.97 10" +
            "3.796l6.75 11.526-6.704 11.475c-29.582 50.622-31.893 131.42-5.469 191.171 9.354 21.147 21.45 38.88 38.95 57.09 17.322 18" +
            ".027 31.46 29.09 47.495 37.165 11.159 5.62 38.625 14.893 44.11 14.893 2.18 0 3.167 3.786 4.819 18.465 5.663 50.333 22.96" +
            " 85.732 59.575 121.928 47.22 46.682 106.142 69.667 169.52 66.133 34.785-1.939 58.61-10.977 76.168-28.895 13.63-13.91 21." +
            "762-28.324 26.559-47.081 3.225-12.609 3.465-19.67 3.47-101.441l.004-87.889 21.164-23.248c11.64-12.788 21.777-23.249 22.5" +
            "24-23.249 1.839 0 3.669 77.886 3.674 156.318.004 71.69 1.064 80.29 12.553 101.845 7.129 13.374 25.608 30.674 40.705 38.1" +
            "07 34.564 17.016 92.624 18.884 136.192 4.386 77.556-25.808 139.29-102.032 143.489-177.165l.894-16.002 14.927-3.684c64.34" +
            "8-15.887 120.738-80.205 134.659-153.595 5.738-30.245 4.951-72.148-1.851-98.62-3.408-13.261-15.797-39.677-23.161-49.38l-5" +
            ".692-7.5 6.245-8.18c23.57-30.877 33.948-82.3 25.998-128.809-13.223-77.353-65.6-139.298-137.726-162.885l-11.59-3.79-1.11-" +
            "14.443c-5.72-74.425-63.763-142.956-145.448-171.729-28.076-9.889-45.9-12.53-77.663-11.501-42.6 1.377-67.79 10.056-87.621 " +
            "30.181-13.556 13.756-21.407 29.065-23.872 46.541-1.145 8.13-1.717 46.58-1.498 100.58l.354 87.42-12.987 13.22c-13.71 13.9" +
            "51-28.892 26.88-31.571 26.88-.942 0-1.609-45.134-1.626-110.102-.034-120.395-.299-124.132-10.175-143.654-10.368-20.493-27" +
            ".586-35.408-49.342-42.737-24.74-8.334-68.104-11.033-97.602-6.074",
    )
private val Bolt =
    mark(
        "M665.277 182.274C647.06 198.458 525.398 317.085 371.91 468.325c-62.032 61.124-89.914 89.74-89.897 92.261.068 9.163-1.31 " +
            "8.99 63.517 8.043 97.479-1.42 101.737-1.333 107.175 2.234 3.532 2.316 4.742 4.557 4.742 8.773 0 3.362-8.627 25.617-21.24" +
            " 54.791-87.36 202.056-91.184 211.43-86.271 211.43.7 0 22.243-20.725 47.874-46.058C511.507 687.426 617.164 584.106 648.7 " +
            "554.462c43.961-41.326 83.96-81.339 90.934-90.966 4.625-6.383 5.17-8.145 3.506-11.309-1.085-2.061-2.841-4.328-3.903-5.037" +
            "s-35.152-1.3-75.757-1.316l-73.825-.026-3.614-3.948c-7.127-7.787-6.743-9.616 10.664-50.744 9.122-21.55 21.412-51.276 27.3" +
            "1-66.06 5.9-14.785 18.107-44.394 27.127-65.799 35.37-83.923 36.684-87.397 34.029-90.051-2.081-2.081-4.996-.165-19.894 13" +
            ".068",
    )

private fun mark(data: String) = PathParser().parsePathString(data).toPath()
