package com.lawthal.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import com.lawthal.app.data.Repo

enum class Tab(val label: String, val icon: ImageVector) {
    Today("Today", Ic.Today), Sections("Sections", Ic.Sections), Saved("Saved", Ic.Saved),
    Search("Search", Icons.Filled.Search), Settings("Settings", Icons.Filled.Settings)
}

sealed interface Route {
    data class Home(val tab: Tab) : Route
    data class Read(val slug: String) : Route
    data class SectionList(val id: String) : Route
    data class Policy(val id: String) : Route
}

class Nav {
    val stack = mutableStateListOf<Route>(Route.Home(Tab.Today))
    val top get() = stack.last()
    fun go(r: Route) { if (top != r) stack.add(r) }
    fun tab(t: Tab) { stack.clear(); stack.add(Route.Home(t)) }
    fun back(): Boolean = if (stack.size > 1) { stack.removeAt(stack.lastIndex); true } else false
    fun read(slug: String) = go(Route.Read(slug))
}

@Composable
fun LawthalRoot(openSlug: String?, consumed: () -> Unit) {
    LawthalTheme {
        val nav = remember { Nav() }
        val feed = Repo.feed
        LaunchedEffect(Unit) { Repo.load(); Repo.refresh() }
        LaunchedEffect(openSlug, feed) {
            if (openSlug != null && feed != null) { if (feed.article(openSlug) != null) nav.read(openSlug); consumed() }
        }
        BackHandler(enabled = nav.stack.size > 1) { nav.back() }
        if (feed == null) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            return@LawthalTheme
        }
        val top = nav.top
        val home = top as? Route.Home
        Scaffold(
            bottomBar = {
                if (home != null) {
                    // On Today the bar sits on the dark story cards.
                    val onCards = home.tab == Tab.Today
                    NavigationBar(
                        containerColor = if (onCards) Ink else MaterialTheme.colorScheme.surface,
                        contentColor = if (onCards) androidx.compose.ui.graphics.Color.White else MaterialTheme.colorScheme.onSurface,
                    ) {
                        Tab.entries.forEach { t ->
                            NavigationBarItem(
                                selected = home.tab == t, onClick = { nav.tab(t) },
                                icon = { Icon(t.icon, contentDescription = null) }, label = { Text(t.label) },
                                colors = if (onCards) NavigationBarItemDefaults.colors(
                                    selectedIconColor = Ink, indicatorColor = Gold, selectedTextColor = Gold,
                                    unselectedIconColor = androidx.compose.ui.graphics.Color(0xB3FFFFFF),
                                    unselectedTextColor = androidx.compose.ui.graphics.Color(0xB3FFFFFF),
                                ) else NavigationBarItemDefaults.colors(indicatorColor = MaterialTheme.colorScheme.secondaryContainer),
                            )
                        }
                    }
                }
            },
        ) { pad ->
            AnimatedContent(
                targetState = top, label = "nav",
                transitionSpec = {
                    if (targetState is Route.Home && initialState is Route.Home) fadeIn(tween(160)) togetherWith fadeOut(tween(120))
                    else if (nav.stack.contains(initialState)) slideInHorizontally(tween(260)) { it / 3 } + fadeIn(tween(200)) togetherWith fadeOut(tween(160))
                    else fadeIn(tween(200)) togetherWith slideOutHorizontally(tween(260)) { it / 3 } + fadeOut(tween(200))
                },
            ) { r ->
                when (r) {
                    is Route.Home -> Box(Modifier.padding(bottom = pad.calculateBottomPadding())) {
                        when (r.tab) {
                            Tab.Today -> TodayScreen(feed, nav)
                            Tab.Sections -> SectionsScreen(feed, nav)
                            Tab.Saved -> SavedScreen(feed, nav)
                            Tab.Search -> SearchScreen(feed, nav)
                            Tab.Settings -> SettingsScreen(feed, nav)
                        }
                    }
                    is Route.Read -> feed.article(r.slug)?.let { ArticleScreen(it, feed, nav) }
                    is Route.SectionList -> SectionListScreen(r.id, feed, nav)
                    is Route.Policy -> PolicyScreen(r.id, feed, nav)
                }
            }
        }
    }
}
