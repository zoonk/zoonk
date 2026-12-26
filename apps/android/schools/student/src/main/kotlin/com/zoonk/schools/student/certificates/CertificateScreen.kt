package com.zoonk.schools.student.certificates

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.print.PrintHelper
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.schools.R
import com.zoonk.schools.api.models.StudentCertificate
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.CertificatePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.study.ReadPage
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import kotlin.math.roundToInt
import com.zoonk.android.R as ZoonkR

/** A student's certificate as their school prints it. Whoever checks its code sees initials instead of the name. */
@Composable
internal fun CertificateScreen(
    page: CertificatePage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val drawn = rememberGraphicsLayer()
    val title = stringResource(R.string.school_certificate_yours)
    val print = {
        scope.launch {
            // A printer needs a picture it can read, whatever the phone drew this one with.
            val picture = drawn.toImageBitmap().asAndroidBitmap().copy(Bitmap.Config.ARGB_8888, false)
            PrintHelper(context).apply { scaleMode = PrintHelper.SCALE_MODE_FIT }.printBitmap(title, picture)
        }
        Unit
    }
    ReadPage(
        title,
        app.students.certificates,
        onBack = { navigator.back() },
        actions = {
            if (PrintHelper.systemSupportsPrint()) {
                IconButton(
                    onClick = print,
                ) { Icon(painterResource(ZoonkR.drawable.ic_print), stringResource(ZoonkR.string.certificates_print)) }
            }
        },
    ) { all ->
        val one = all.certificates.firstOrNull { it.code == page.code }
        if (one == null) {
            NotFoundMessage(onGoHome = { navigator.back() })
        } else {
            Box(
                // The edge tells the paper from the page on a screen, so it stays out of what's printed.
                Modifier.border(1.dp, MaterialTheme.colorScheme.outlineVariant).drawWithContent {
                    val print = PRINT_WIDTH / size.width
                    drawn.record(IntSize(PRINT_WIDTH, (size.height * print).roundToInt())) {
                        scale(print, pivot = Offset.Zero) { this@drawWithContent.drawContent() }
                    }
                    drawContent()
                },
            ) { CertificatePaper(all.name, one, all.school.name) }
        }
    }
}

/** Where anyone checks a certificate. */
private const val CHECK_AT = "zoonk.com/c/"

private const val A4 = 210f / 297

/** An A4 page's dots across at 300 an inch, whatever screen it was drawn on. */
private const val PRINT_WIDTH = 2480
private val INK = Color.Black
private val PAPER = Color.White

/** Ink on paper in light and dark, since it's what comes out of the printer. Its letters grow with the paper and not with the phone's text. */
@Composable
private fun CertificatePaper(
    name: String,
    one: StudentCertificate,
    school: String,
) {
    val day = formatDate(one.completedOn.toJavaLocalDate(), currentLocale(), DateStyle.LongYear)
    BoxWithConstraints(
        Modifier
            .fillMaxWidth()
            .aspectRatio(A4)
            .background(PAPER),
    ) {
        val unit = maxWidth / 100
        val size = with(LocalDensity.current) { { share: Float -> (unit * share).toSp() } }
        val style = MaterialTheme.typography.bodyMedium.copy(color = INK, lineHeight = 1.3.em, letterSpacing = 0.sp)
        val line: @Composable (String, Float, FontWeight) -> Unit = { words, share, weight ->
            Text(words, textAlign = TextAlign.Center, style = style.copy(fontSize = size(share), fontWeight = weight))
        }
        Column(
            Modifier
                .fillMaxSize()
                .padding(
                    unit * 4,
                ).border(unit * 0.3f, INK)
                .padding(unit * 0.9f)
                .border(unit * 0.3f, INK)
                .padding(unit * 6),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            line(school, 3f, FontWeight.SemiBold)
            Spacer(Modifier.weight(1f))
            line(stringResource(R.string.school_certificate_kind), 2.4f, FontWeight.Normal)
            Spacer(Modifier.height(unit * 3))
            line(name, 7f, FontWeight.SemiBold)
            Spacer(Modifier.height(unit * 3))
            line(one.title, 4f, FontWeight.Medium)
            Spacer(Modifier.height(unit * 3))
            line(day, 2.4f, FontWeight.Normal)
            Spacer(Modifier.weight(1.4f))
            Row(horizontalArrangement = Arrangement.spacedBy(unit * 6), verticalAlignment = Alignment.Bottom) {
                Column(Modifier.weight(1f)) {
                    Box(Modifier.fillMaxWidth().height(unit * 0.3f).background(INK))
                    line(school, 2f, FontWeight.Normal)
                }
                Column(horizontalAlignment = Alignment.End) {
                    line(stringResource(R.string.school_certificate_check), 2f, FontWeight.Normal)
                    line(CHECK_AT + one.code, 2f, FontWeight.SemiBold)
                }
            }
        }
    }
}
