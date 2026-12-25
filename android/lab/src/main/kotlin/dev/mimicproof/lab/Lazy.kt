package dev.mimicproof.lab

import android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private data class Line(val id: Int, val name: String, val words: String)

/** The screens of Listed, made with Compose. "lazyCard…" has rows that can be tapped, "…One…" rows with one text. */
@Composable
fun Lazy(app: MainActivity, screen: String, ready: Long) {
    fun guest(at: Int) = "${'A' + at / 26}${'a' + at % 26}".let { Line(at, "Guest $it", "Comment $it") }
    val card = screen.startsWith("lazyCard"); val what = screen.removePrefix("lazyCard").removePrefix("lazy"); val one = what.startsWith("One"); val end = what.removePrefix("One")
    val many = end in setOf("Server", "Pushed", "LostLong")
    val rows = remember { mutableStateListOf<Line>().apply { for (i in 0 until if (many) 40 else if (end == "Keyboard") 6 else 3) add(guest(i)) } }
    var words by remember { mutableStateOf("") }
    var title by remember { mutableStateOf("Title") }
    val list = rememberLazyListState(); val go = rememberCoroutineScope(); val keyboard = LocalSoftwareKeyboardController.current; val focus = LocalFocusManager.current; val field = remember { FocusRequester() }
    if (end == "Keyboard") app.window.setSoftInputMode(SOFT_INPUT_ADJUST_RESIZE)
    fun after(own: Line) { when (end) {
        "Stays" -> Unit
        "Redraw" -> { val all = rows.toList(); rows.clear(); go.launch { delay(300); rows.addAll(all) } }
        "Server" -> { rows.removeAt(0); rows.add(0, own.copy(id = 2_000)) }
        "Pushed" -> { for (i in 0 until 15) rows.add(0, Line(3_000 + i, "Visitor", "New comment ${'a' + i}")); go.launch { list.scrollToItem(0) } }
        "Keyboard" -> { field.requestFocus(); keyboard?.show() }
        "Lost", "LostLong" -> rows.remove(own)
        else -> error("unknown screen: $screen")
    } }
    Column(Modifier.fillMaxSize()) {
        TextField(words, { words = it }, Modifier.fillMaxWidth().focusRequester(field), placeholder = { Text("Comment") }, singleLine = true)
        Button({
            val own = Line(1_000, "Me", words)
            app.note("hit post"); words = ""; focus.clearFocus(); keyboard?.hide()
            rows.add(if (many) 0 else rows.size, own)
            go.launch { list.scrollToItem(if (many) 0 else rows.size - 1); delay(ready); after(own); app.note("ready $screen") }
        }) { Text("Post") }
        Button({ title = if (title == "Title") "Comments" else "Title" }) { Text(title) }
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), list) {
            items(rows, { it.id }) { r -> Row((if (card) Modifier.clickable { app.note("hit row") } else Modifier).fillMaxWidth().padding(8.dp)) { if (!one) Text(r.name, Modifier.padding(end = 16.dp)); Text(r.words) } }
        }
    }
}
