package com.lawthal.app.ui

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.lawthal.app.data.Article
import com.lawthal.app.data.Prefs
import com.lawthal.app.data.Repo
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

private val LONG = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.UK)
private val SHORT = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.UK)
fun longDate(iso: String) = runCatching { LocalDate.parse(iso.take(10)).format(LONG) }.getOrDefault(iso)
fun shortDate(iso: String) = runCatching { LocalDate.parse(iso.take(10)).format(SHORT) }.getOrDefault(iso)

/** A piece's licensed image, cropped around its focal point. Decorative: the text beside it carries the meaning. */
@Composable
fun ArticleImage(a: Article, modifier: Modifier = Modifier, maxWidth: Int = 1080) {
    val img = a.image
    val bmp by produceState(img?.let { Repo.cached(it.id, maxWidth) }, img?.id) {
        if (img != null && value == null) value = Repo.image(img.id, maxWidth)
    }
    Box(modifier.background(Color(0xFF1B1C1F))) {
        bmp?.let {
            Image(
                it.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop,
                alignment = BiasAlignment(img!!.focusX * 2 - 1, img.focusY * 2 - 1), modifier = Modifier.matchParentSize(),
            )
        }
    }
}

/** The piece's single topic, as on the site's cards. */
@Composable
fun TopicChip(topic: String, onDark: Boolean = false) {
    if (topic.isBlank()) return
    Text(
        topic.uppercase(Locale.UK), maxLines = 1, overflow = TextOverflow.Ellipsis,
        style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.5.sp, letterSpacing = 1.sp),
        color = Ink,
        modifier = Modifier.clip(RoundedCornerShape(50)).background(Gold).padding(horizontal = 10.dp, vertical = 5.dp),
    )
}

@Composable
fun Kicker(text: String, color: Color = MaterialTheme.colorScheme.secondary) {
    Text(text.uppercase(Locale.UK), style = MaterialTheme.typography.labelSmall, color = color, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

@Composable
fun SaveButton(slug: String, tint: Color = MaterialTheme.colorScheme.onSurface) {
    val on = Prefs.isSaved(slug)
    IconButton(onClick = { Prefs.toggleSave(slug) }, modifier = Modifier.semantics {
        contentDescription = "Save this piece"; stateDescription = if (on) "Saved" else "Not saved"
    }) {
        Icon(if (on) Ic.Saved else Ic.SavedOutline, contentDescription = null, tint = if (on) Gold else tint)
    }
}

/** A piece in a list: image, section and topic, headline, date. */
@Composable
fun ArticleRow(a: Article, onOpen: (String) -> Unit) {
    val read = a.slug in Prefs.read
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClickLabel = "Read the analysis") { onOpen(a.slug) }
            .padding(horizontal = 20.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        ArticleImage(a, Modifier.size(84.dp).clip(RoundedCornerShape(12.dp)), maxWidth = 360)
        Column(Modifier.weight(1f)) {
            Kicker("${a.format} · ${a.sectionLabel}")
            Spacer(Modifier.height(4.dp))
            Text(a.title, style = MaterialTheme.typography.titleMedium, maxLines = 3, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(6.dp))
            Text(
                "${a.dateLabel} · ${shortDate(a.eventDate)}" + (if (a.topic.isNotBlank()) " · ${a.topic}" else "") + (if (read) " · ✓ Read" else ""),
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2,
            )
        }
    }
    HorizontalDivider(Modifier.padding(start = 118.dp, end = 20.dp), color = MaterialTheme.colorScheme.outlineVariant)
}

@Composable
fun EmptyNote(title: String, body: String) {
    Column(Modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(title, style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.height(8.dp))
        Text(body, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
fun ScreenTitle(title: String, sub: String? = null) {
    Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 8.dp)) {
        Text(title, style = MaterialTheme.typography.headlineMedium)
        sub?.let { Spacer(Modifier.height(4.dp)); Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

@Composable
fun Dot() = Spacer(Modifier.width(6.dp))

fun openUrl(context: Context, url: String) {
    if (url.isBlank()) return
    try { CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(context, Uri.parse(url)) }
    catch (_: ActivityNotFoundException) { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
}

/** Shares the headline, our summary and the link (the link only once the site has its real address). */
fun share(context: Context, a: Article) {
    val link = a.url.takeUnless { it.contains("example.com") }.orEmpty()
    val text = listOf(a.title, a.dek, link).filter { it.isNotBlank() }.joinToString("\n\n")
    context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain")
        .putExtra(Intent.EXTRA_SUBJECT, a.title).putExtra(Intent.EXTRA_TEXT, "$text\n\nvia Lawthal"), "Share this analysis"))
}

@Composable
fun ctx(): Context = LocalContext.current

val BoldWeight = FontWeight.Bold
