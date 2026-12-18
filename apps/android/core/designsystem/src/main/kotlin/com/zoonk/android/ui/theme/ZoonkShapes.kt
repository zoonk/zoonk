package com.zoonk.android.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.ui.graphics.Shape

/**
 * Main's radii (`--radius` in globals.css) in Material's slots, so its components take them: chips
 * `extraSmall`, small buttons and tabs `small`, and main's `rounded-xl` for cards, answer options and panels in
 * `medium` and `large`. Dialogs, sheets and pickers keep
 * Material's `extraLarge`: they're the system's containers, as iOS keeps its sheets. Buttons and toggles take
 * `lg`, which no slot holds, through the design system.
 */
internal val ZoonkMaterialShapes =
    Shapes(
        extraSmall = RoundedCornerShape(ZoonkRadius.sm),
        small = RoundedCornerShape(ZoonkRadius.md),
        medium = RoundedCornerShape(ZoonkRadius.xl),
        large = RoundedCornerShape(ZoonkRadius.xl),
    )

val Shapes.chip get() = extraSmall

val TOGGLE_SHAPE: Shape = RoundedCornerShape(ZoonkRadius.lg)
