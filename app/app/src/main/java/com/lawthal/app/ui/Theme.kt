package com.lawthal.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.sp
import com.lawthal.app.data.Prefs

val Ink = Color(0xFF111214)
val Gold = Color(0xFFECAD29)
val GoldInk = Color(0xFF8A5A00)
val Soft = Color(0xFF5C5F66)
val Panel = Color(0xFFF6F6F7)

private val Light = lightColorScheme(
    primary = Ink, onPrimary = Color.White, secondary = GoldInk, onSecondary = Color.White,
    tertiary = Gold, background = Color.White, onBackground = Ink, surface = Color.White, onSurface = Ink,
    surfaceVariant = Panel, onSurfaceVariant = Soft, surfaceContainer = Panel, surfaceContainerLow = Color(0xFFFAFAFB),
    surfaceContainerHigh = Color(0xFFEFEFF1), outline = Color(0x33111214), outlineVariant = Color(0x1F111214),
    secondaryContainer = Color(0xFFFBEBC8), onSecondaryContainer = Color(0xFF3D2800),
)
private val Dark = darkColorScheme(
    primary = Color(0xFFF2F2F3), onPrimary = Ink, secondary = Gold, onSecondary = Ink,
    tertiary = Gold, background = Color(0xFF0C0C0D), onBackground = Color(0xFFEDEDEF), surface = Color(0xFF0C0C0D),
    onSurface = Color(0xFFEDEDEF), surfaceVariant = Color(0xFF1B1C1F), onSurfaceVariant = Color(0xFFA9ABB2),
    surfaceContainer = Color(0xFF17181A), surfaceContainerLow = Color(0xFF121315), surfaceContainerHigh = Color(0xFF222326),
    outline = Color(0x40FFFFFF), outlineVariant = Color(0x26FFFFFF),
    secondaryContainer = Color(0xFF3D2E0B), onSecondaryContainer = Color(0xFFFBE3AE),
)

val Serif = FontFamily.Serif
private val base = Typography()
private val Type = Typography(
    displaySmall = TextStyle(fontFamily = Serif, fontWeight = FontWeight.Bold, fontSize = 30.sp, lineHeight = 36.sp),
    headlineMedium = TextStyle(fontFamily = Serif, fontWeight = FontWeight.Bold, fontSize = 27.sp, lineHeight = 33.sp),
    headlineSmall = TextStyle(fontFamily = Serif, fontWeight = FontWeight.Bold, fontSize = 22.sp, lineHeight = 28.sp),
    titleLarge = TextStyle(fontFamily = Serif, fontWeight = FontWeight.Bold, fontSize = 20.sp, lineHeight = 26.sp),
    titleMedium = TextStyle(fontFamily = Serif, fontWeight = FontWeight.Bold, fontSize = 17.sp, lineHeight = 23.sp),
    bodyLarge = TextStyle(fontFamily = Serif, fontSize = 18.sp, lineHeight = 29.sp),
    bodyMedium = base.bodyMedium.copy(fontSize = 15.sp, lineHeight = 22.sp),
    labelSmall = base.labelSmall.copy(fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp),
)

@Composable
fun isDark(): Boolean = when (Prefs.theme) { "dark" -> true; "light" -> false; else -> isSystemInDarkTheme() }

@Composable
fun LawthalTheme(content: @Composable () -> Unit) {
    val d = LocalDensity.current
    // The reader's text size applies on top of the phone's own font size setting.
    CompositionLocalProvider(LocalDensity provides Density(d.density, d.fontScale * Prefs.textScale)) {
        MaterialTheme(colorScheme = if (isDark()) Dark else Light, typography = Type, content = content)
    }
}
