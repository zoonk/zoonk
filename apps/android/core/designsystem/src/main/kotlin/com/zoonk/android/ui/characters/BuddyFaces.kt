package com.zoonk.android.ui.characters

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin

/** Every face has its eyes at x 44 and 76, y 58, and its mouth near y 80, so every pair of glasses fits it. */
internal fun ArtPainter.drawBuddyFace(
    expression: BuddyExpression,
    snores: Boolean,
) {
    when (expression) {
        BuddyExpression.Neutral -> {
            openEyes(Faces.eyeLeft, Faces.eyeRight)
            lineMouth(Faces.neutralMouth)
        }

        BuddyExpression.Happy -> {
            openEyes(Faces.eyeLeft, Faces.eyeRight)
            lineMouth(Faces.happyMouth)
        }

        BuddyExpression.Cheer -> {
            arcEyes(Faces.cheerEyeLeft, Faces.cheerEyeRight, 3.4f)
            part(CharacterPart.Mouth, MouthPivot) {
                fill(Faces.cheerMouth, Ink)
                fill(Faces.cheerTongue, Color(0xFFFF7AB6))
            }
        }

        BuddyExpression.Proud -> {
            arcEyes(Faces.proudEyeLeft, Faces.proudEyeRight, 3.2f)
            brows(Faces.proudBrowLeft, Faces.proudBrowRight)
            lineMouth(Faces.proudMouth)
        }

        BuddyExpression.Wow -> {
            openEyes(Faces.wowEyeLeft, Faces.wowEyeRight)
            part(CharacterPart.Mouth, MouthPivot) { fill(Faces.wowMouth, Ink) }
        }

        BuddyExpression.Think -> {
            openEyes(Faces.thinkEyeLeft, Faces.thinkEyeRight)
            lineMouth(Faces.thinkMouth)
        }

        BuddyExpression.Kind -> {
            openEyes(Faces.eyeLeft, Faces.eyeRight)
            brows(Faces.kindBrowLeft, Faces.kindBrowRight)
            lineMouth(Faces.kindMouth)
        }

        BuddyExpression.Sleepy -> {
            part(CharacterPart.EyeLeft, EyePivotLeft) { stroke(Faces.sleepyEyeLeft, Pupil, 3.2f, cap = StrokeCap.Round) }
            part(CharacterPart.EyeRight, EyePivotRight) { stroke(Faces.sleepyEyeRight, Pupil, 3.2f, cap = StrokeCap.Round) }
            part(CharacterPart.Mouth, MouthPivot) { fill(Faces.sleepyMouth, Ink) }
            if (snores) {
                part(CharacterPart.Snore, Offset(104f, 20f)) {
                    stroke(Faces.snoreBig, Color(0xFF8B93C9), 2.6f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                    stroke(Faces.snoreSmall, Color(0xFFB3B9DD), 2f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                }
            }
        }
    }
}

internal const val SLEEPY_EYES_OFFSET = 3f

private class OpenEye(
    val part: CharacterPart,
    val pupilPart: CharacterPart,
    white: FloatArray,
    pupil: FloatArray,
    glint: FloatArray,
) {
    val pivot = if (part == CharacterPart.EyeLeft) EyePivotLeft else EyePivotRight
    val white = ellipse(white[0], white[1], white[2], white[3])
    val pupilPivot = Offset(pupil[0], pupil[1])
    val pupil = circle(pupil[0], pupil[1], pupil[2])
    val glint = circle(glint[0], glint[1], glint[2])
}

private fun ArtPainter.openEyes(
    left: OpenEye,
    right: OpenEye,
) {
    openEye(left)
    openEye(right)
    part(CharacterPart.LidLeft, EyePivotLeft) { stroke(Faces.lidLeft, Pupil, 3.2f, cap = StrokeCap.Round) }
    part(CharacterPart.LidRight, EyePivotRight) { stroke(Faces.lidRight, Pupil, 3.2f, cap = StrokeCap.Round) }
}

private fun ArtPainter.openEye(eye: OpenEye) {
    part(eye.part, eye.pivot) {
        fill(eye.white, Color.White)
        part(eye.pupilPart, eye.pupilPivot) {
            fill(eye.pupil, Pupil)
            fill(eye.glint, Color.White)
        }
    }
}

private fun ArtPainter.arcEyes(
    left: Path,
    right: Path,
    width: Float,
) {
    part(CharacterPart.EyeLeft, EyePivotLeft) { stroke(left, Pupil, width, cap = StrokeCap.Round) }
    part(CharacterPart.EyeRight, EyePivotRight) { stroke(right, Pupil, width, cap = StrokeCap.Round) }
}

private fun ArtPainter.lineMouth(path: Path) {
    part(CharacterPart.Mouth, MouthPivot) { stroke(path, Ink, 3f, cap = StrokeCap.Round) }
}

private fun ArtPainter.brows(
    left: Path,
    right: Path,
) {
    part(CharacterPart.BrowLeft, Offset(42f, 38f)) { stroke(left, Ink, 3f, alpha = 0.5f, cap = StrokeCap.Round) }
    part(CharacterPart.BrowRight, Offset(78f, 38f)) { stroke(right, Ink, 3f, alpha = 0.5f, cap = StrokeCap.Round) }
}

private object Faces {
    val eyeLeft = eye(CharacterPart.EyeLeft, white(44f, 58f, 8.5f, 9.5f), dot(45f, 60f, 5.4f), dot(47f, 57.5f, 1.9f))
    val eyeRight = eye(CharacterPart.EyeRight, white(76f, 58f, 8.5f, 9.5f), dot(77f, 60f, 5.4f), dot(79f, 57.5f, 1.9f))
    val wowEyeLeft = eye(CharacterPart.EyeLeft, white(44f, 58f, 9.5f, 10.5f), dot(44f, 58f, 4f), dot(45.5f, 56.5f, 1.4f))
    val wowEyeRight = eye(CharacterPart.EyeRight, white(76f, 58f, 9.5f, 10.5f), dot(76f, 58f, 4f), dot(77.5f, 56.5f, 1.4f))
    val thinkEyeLeft = eye(CharacterPart.EyeLeft, white(44f, 58f, 8.5f, 9.5f), dot(47.5f, 55f, 5.2f), dot(49f, 53f, 1.7f))
    val thinkEyeRight = eye(CharacterPart.EyeRight, white(76f, 58f, 8.5f, 9.5f), dot(79.5f, 55f, 5.2f), dot(81f, 53f, 1.7f))
    val lidLeft = svg("M36 61 Q44 64 52 61")
    val lidRight = svg("M68 61 Q76 64 84 61")
    val cheerEyeLeft = svg("M37 60 Q44 51 51 60")
    val cheerEyeRight = svg("M69 60 Q76 51 83 60")
    val proudEyeLeft = svg("M37.5 59.5 Q44 54 50.5 59.5")
    val proudEyeRight = svg("M69.5 59.5 Q76 54 82.5 59.5")
    val sleepyEyeLeft = svg("M37 58 Q44 63 51 58").apply { translate(Offset(0f, SLEEPY_EYES_OFFSET)) }
    val sleepyEyeRight = svg("M69 58 Q76 63 83 58").apply { translate(Offset(0f, SLEEPY_EYES_OFFSET)) }
    val proudBrowLeft = svg("M35 40.5 Q42 35.5 50 37.5")
    val proudBrowRight = svg("M85 40.5 Q78 35.5 70 37.5")
    val kindBrowLeft = svg("M34 40 Q41 36 50 38")
    val kindBrowRight = svg("M86 40 Q79 36 70 38")
    val neutralMouth = svg("M55.5 81 Q60 82.6 64.5 81")
    val happyMouth = svg("M54 79 Q60 85 66 79")
    val cheerMouth = svg("M52 77 Q60 90 68 77 Z")
    val cheerTongue = svg("M55.5 81 Q60 85 64.5 81")
    val proudMouth = svg("M52.5 79.5 Q60 86.5 68 78")
    val wowMouth = ellipse(60f, 81f, 4.2f, 5f)
    val thinkMouth = svg("M55 81 Q60 79.5 66 81")
    val kindMouth = svg("M55 80 Q60 83.5 65 80")
    val sleepyMouth = ellipse(60f, 82f, 3.4f, 2.6f)
    val snoreBig = svg("M96 20 h8 l-8 10 h8")
    val snoreSmall = svg("M106 9 h6 l-6 7.5 h6")

    private fun eye(
        part: CharacterPart,
        white: FloatArray,
        pupil: FloatArray,
        glint: FloatArray,
    ) = OpenEye(
        part,
        if (part == CharacterPart.EyeLeft) CharacterPart.PupilLeft else CharacterPart.PupilRight,
        white,
        pupil,
        glint,
    )

    private fun white(
        x: Float,
        y: Float,
        radiusX: Float,
        radiusY: Float,
    ) = floatArrayOf(x, y, radiusX, radiusY)

    private fun dot(
        x: Float,
        y: Float,
        radius: Float,
    ) = floatArrayOf(x, y, radius)
}

private val Ink = Color(0xFF221B52)
private val Pupil = Color(0xFF16123A)
private val EyePivotLeft = Offset(44f, 61f)
private val EyePivotRight = Offset(76f, 61f)
private val MouthPivot = Offset(60f, 80f)
