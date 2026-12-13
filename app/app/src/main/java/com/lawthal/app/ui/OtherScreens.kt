package com.lawthal.app.ui

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.text.method.LinkMovementMethod
import android.widget.TextView
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.text.HtmlCompat
import com.lawthal.app.BuildConfig
import com.lawthal.app.data.Feed
import com.lawthal.app.data.Prefs
import com.lawthal.app.data.Repo
import com.lawthal.app.widget.TodayWidget
import kotlinx.coroutines.launch

@Composable
private fun BackBar(title: String, nav: Nav) {
    Row(Modifier.fillMaxWidth().statusBarsPadding().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = { nav.back() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
        Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 1)
    }
}

// ---------- Sections ----------
@Composable
fun SectionsScreen(feed: Feed, nav: Nav) {
    LazyColumn(Modifier.fillMaxSize().statusBarsPadding()) {
        item { ScreenTitle("Sections", "Follow the ones you track. Your choices stay on this phone.") }
        items(feed.sections, key = { it.id }) { s ->
            val n = feed.articles.count { it.section == s.id }
            val on = s.id in Prefs.followed
            Column(
                Modifier.padding(horizontal = 20.dp, vertical = 7.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp))
                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(18.dp))
                    .clickable(role = Role.Button, onClickLabel = "Open section") { nav.go(Route.SectionList(s.id)) }.padding(18.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(s.label, style = MaterialTheme.typography.titleLarge)
                        Text("$n ${if (n == 1) "analysis" else "analyses"}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    FilterChip(selected = on, onClick = { Prefs.toggleFollow(s.id) }, label = { Text(if (on) "Following" else "Follow") })
                }
                Spacer(Modifier.height(8.dp))
                Text(s.beat, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
        }
        item { PolicyLinks(feed, nav) }
    }
}

@Composable
fun SectionListScreen(id: String, feed: Feed, nav: Nav) {
    val s = feed.section(id) ?: return
    val list = feed.articles.filter { it.section == id }
    LazyColumn(Modifier.fillMaxSize()) {
        item { BackBar(s.label, nav) }
        item {
            Column(Modifier.padding(horizontal = 20.dp)) {
                Text(s.label, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
                Spacer(Modifier.height(6.dp))
                Text(s.beat, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(10.dp))
                val on = id in Prefs.followed
                FilterChip(selected = on, onClick = { Prefs.toggleFollow(id) }, label = { Text(if (on) "Following" else "Follow this section") })
            }
        }
        if (list.isEmpty()) item { EmptyNote("Nothing here yet", "New analyses in this section will appear here.") }
        items(list, key = { it.slug }) { ArticleRow(it) { slug -> nav.read(slug) } }
        item { Spacer(Modifier.navigationBarsPadding().height(24.dp)) }
    }
}

// ---------- Saved ----------
@Composable
fun SavedScreen(feed: Feed, nav: Nav) {
    val list = Prefs.saved.mapNotNull(feed::article)
    LazyColumn(Modifier.fillMaxSize().statusBarsPadding()) {
        item { ScreenTitle("Saved", if (list.isEmpty()) null else "${list.size} saved on this phone, readable offline.") }
        if (list.isEmpty()) item { EmptyNote("Nothing saved yet", "Tap the ribbon on any card or analysis to keep it here.") }
        items(list, key = { it.slug }) { ArticleRow(it) { slug -> nav.read(slug) } }
    }
}

// ---------- Search ----------
@Composable
fun SearchScreen(feed: Feed, nav: Nav) {
    var q by rememberSaveable { mutableStateOf("") }
    var sec by rememberSaveable { mutableStateOf<String?>(null) }
    val terms = q.lowercase().split(Regex("\\s+")).filter { it.isNotBlank() }
    val hits = feed.articles.filter { a -> (sec == null || a.section == sec) && terms.all { it in a.haystack } }
    LazyColumn(Modifier.fillMaxSize().statusBarsPadding()) {
        item { ScreenTitle("Search") }
        item {
            OutlinedTextField(
                q, { q = it }, Modifier.fillMaxWidth().padding(horizontal = 20.dp), singleLine = true,
                placeholder = { Text("Judgments, statutes, regulators", maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp)) },
                leadingIcon = { Icon(Icons.Filled.Search, null) },
                trailingIcon = { if (q.isNotEmpty()) IconButton(onClick = { q = "" }) { Icon(Icons.Filled.Clear, "Clear search") } },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), shape = RoundedCornerShape(50),
                textStyle = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp),
            )
            FlowRow(Modifier.padding(horizontal = 20.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = sec == null, onClick = { sec = null }, label = { Text("All") })
                feed.sections.forEach { s -> FilterChip(selected = sec == s.id, onClick = { sec = if (sec == s.id) null else s.id }, label = { Text(s.navLabel) }) }
            }
            if (terms.isNotEmpty() || sec != null) Text("${hits.size} ${if (hits.size == 1) "result" else "results"}", fontSize = 13.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 20.dp))
        }
        if (hits.isEmpty()) item { EmptyNote("No matches", "Try a statute, a court, a party or a regulator.") }
        items(hits, key = { it.slug }) { ArticleRow(it) { slug -> nav.read(slug) } }
    }
}

// ---------- Settings ----------
@Composable
fun SettingsScreen(feed: Feed, nav: Nav) {
    val context = ctx()
    val scope = rememberCoroutineScope()
    var confirmErase by remember { mutableStateOf(false) }
    val askNotify = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> Prefs.updateAlerts(ok) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding()) {
        ScreenTitle("Settings")

        Group("Reading") {
            Text("Theme", fontWeight = FontWeight.Bold)
            listOf("system" to "Same as phone", "light" to "Light", "dark" to "Dark").forEach { (k, label) ->
                Row(Modifier.fillMaxWidth().clickable(role = Role.RadioButton) { Prefs.updateTheme(k) }, verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(selected = Prefs.theme == k, onClick = { Prefs.updateTheme(k) }); Text(label)
                }
            }
            Spacer(Modifier.height(10.dp))
            Text("Text size · ${(Prefs.textScale * 100).toInt()}%", fontWeight = FontWeight.Bold)
            Slider(value = Prefs.textScale, onValueChange = { Prefs.updateTextScale((it * 20).toInt() / 20f) }, valueRange = .85f..1.4f)
            Text("The Supreme Court read the balance sheets as a whole.", style = MaterialTheme.typography.bodyLarge)
            Spacer(Modifier.height(10.dp))
            Text("Listening speed · ${Prefs.speechRate}×", fontWeight = FontWeight.Bold)
            Slider(value = Prefs.speechRate, onValueChange = { Prefs.updateSpeechRate((it * 20).toInt() / 20f) }, valueRange = .75f..1.5f)
            Text("Listen uses your phone's own text-to-speech voice.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }

        Group("Alerts") {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("New analyses in sections I follow", fontWeight = FontWeight.Bold)
                    Text(
                        if (!Repo.canRefresh) "Alerts start once Lawthal's site is live; this version reads the pieces bundled with it."
                        else "Checked by this phone every few hours. No account, no push service, nothing about you is sent.",
                        fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Switch(checked = Prefs.alerts, onCheckedChange = { on ->
                    if (!on) Prefs.updateAlerts(false)
                    else if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                        askNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
                    else Prefs.updateAlerts(true)
                })
            }
            Spacer(Modifier.height(8.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                feed.sections.forEach { s -> FilterChip(selected = s.id in Prefs.followed, onClick = { Prefs.toggleFollow(s.id) }, label = { Text(s.navLabel) }) }
            }
        }

        Group("Offline library") {
            Text("${feed.articles.size} analyses on this phone, with their evidence and images.", style = MaterialTheme.typography.bodyMedium)
            Text("Edition of ${longDate(feed.generated)}.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Repo.lastError?.let { Text("Could not update: $it", fontSize = 13.sp, color = MaterialTheme.colorScheme.error) }
            if (Repo.canRefresh) Row {
                TextButton(enabled = !Repo.refreshing, onClick = { scope.launch { Repo.refresh(); TodayWidget.refreshAll(context) } }) {
                    Text(if (Repo.refreshing) "Updating…" else "Update now")
                }
                TextButton(onClick = { Repo.clearDownloads() }) { Text("Remove downloads") }
            }
        }

        Group("Your data") {
            Text(
                "Lawthal has no accounts, ads, analytics or trackers. What you save, follow and read, and your settings, are kept only on this phone and are not backed up to any cloud. " +
                    "The app contacts only Lawthal's own site to fetch new pieces, and a source's site when you open it.",
                style = MaterialTheme.typography.bodyMedium,
            )
            Spacer(Modifier.height(8.dp))
            OutlinedButton(onClick = { confirmErase = true }) { Text("Erase my data on this phone") }
        }

        Group("About Lawthal") { PolicyLinksInner(feed, nav) }
        Text(
            "${feed.name} · ${feed.motto}\nPublished by ${feed.publisherName} · Version ${BuildConfig.VERSION_NAME}\n" +
                "Independent; not affiliated with any court, government or regulator. Not legal advice.",
            fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(20.dp),
        )
    }
    if (confirmErase) AlertDialog(
        onDismissRequest = { confirmErase = false },
        title = { Text("Erase your data?") },
        text = { Text("This removes your saved pieces, followed sections, reading history and settings from this phone. It cannot be undone.") },
        confirmButton = { TextButton(onClick = { Prefs.clearAll(); Repo.clearDownloads(); confirmErase = false }) { Text("Erase") } },
        dismissButton = { TextButton(onClick = { confirmErase = false }) { Text("Cancel") } },
    )
}

@Composable
private fun Group(title: String, content: @Composable () -> Unit) {
    Column(Modifier.padding(horizontal = 20.dp, vertical = 8.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp))
        .background(MaterialTheme.colorScheme.surfaceVariant).padding(18.dp)) {
        Kicker(title); Spacer(Modifier.height(10.dp)); content()
    }
}

@Composable
private fun PolicyLinks(feed: Feed, nav: Nav) {
    Column(Modifier.padding(20.dp)) { Kicker("About Lawthal"); Spacer(Modifier.height(6.dp)); PolicyLinksInner(feed, nav) }
}

@Composable
private fun PolicyLinksInner(feed: Feed, nav: Nav) {
    feed.pages.forEachIndexed { i, p ->
        if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        Text(p.title, style = MaterialTheme.typography.bodyLarge.copy(fontSize = 16.sp),
            modifier = Modifier.fillMaxWidth().clickable(role = Role.Button) { nav.go(Route.Policy(p.id)) }.padding(vertical = 12.dp))
    }
}

// ---------- Policy pages (the same text as the site) ----------
@Composable
fun PolicyScreen(id: String, feed: Feed, nav: Nav) {
    val p = feed.page(id) ?: return
    val color = MaterialTheme.colorScheme.onSurface.toArgb()
    val link = MaterialTheme.colorScheme.secondary.toArgb()
    val size = MaterialTheme.typography.bodyLarge.fontSize.value
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        BackBar(p.title, nav)
        Text(p.title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.padding(horizontal = 20.dp).semantics { heading() })
        AndroidView(
            factory = { c -> TextView(c).apply { movementMethod = LinkMovementMethod.getInstance(); setLineSpacing(0f, 1.35f) } },
            update = { tv ->
                // Links inside the policies point to the site's own pages; inside the app they open their in-app equivalents in the list above.
                tv.text = HtmlCompat.fromHtml(p.html, HtmlCompat.FROM_HTML_MODE_COMPACT)
                tv.setTextColor(color); tv.setLinkTextColor(link); tv.textSize = size * 0.95f
            },
            modifier = Modifier.padding(20.dp).navigationBarsPadding(),
        )
    }
}
