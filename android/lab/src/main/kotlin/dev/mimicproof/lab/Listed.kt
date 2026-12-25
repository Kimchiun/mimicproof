package dev.mimicproof.lab

import android.graphics.Color
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

/**
 * A list of comments and a field for a new one. "Post" puts what was typed into the list, and some time after that, the list changes once more.
 * The list only keeps the rows that can be seen, as most lists on Android do.
 */
class Listed(private val app: MainActivity, private val slot: FrameLayout, private val ready: Long) {
    /** id: apps compare rows by it to find out what has changed. */
    private data class Row(val id: Int, val name: String, val words: String)

    private val keyboard = app.getSystemService(InputMethodManager::class.java)
    private val rows = ArrayList<Row>()
    private var one = false
    private fun text(s: String) = TextView(app).apply { text = s; textSize = 18f; setTextColor(Color.BLACK); setPadding(0, app.dp(8), app.dp(16), app.dp(8)) }
    private fun guest(at: Int) = "${'A' + at / 26}${'a' + at % 26}".let { Row(at, "Guest $it", "Comment $it") }

    private val shown = object : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        override fun getItemCount() = rows.size
        override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder {
            val row = LinearLayout(app).apply { layoutParams = ViewGroup.LayoutParams(MATCH_PARENT, WRAP_CONTENT); if (!one) addView(text("")); addView(text("")) }
            return object : RecyclerView.ViewHolder(row) {}
        }
        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, at: Int) {
            val row = holder.itemView as LinearLayout
            if (!one) (row.getChildAt(0) as TextView).text = rows[at].name
            (row.getChildAt(row.childCount - 1) as TextView).text = rows[at].words
        }
    }
    private val list = RecyclerView(app).apply { layoutManager = LinearLayoutManager(app); adapter = shown }

    fun show(screen: String) {
        one = screen == "listLostOne"
        val many = screen in setOf("listServer", "listPushed", "listLostLong", "listTrouble")
        for (i in 0 until if (many) 40 else 3) rows += guest(i)
        val field = EditText(app).apply { hint = "Comment"; isSingleLine = true }
        val post = Button(app).apply { text = "Post"; isAllCaps = false }
        val column = LinearLayout(app).apply { orientation = LinearLayout.VERTICAL }
        val title = Button(app).apply { text = "Title"; isAllCaps = false; setOnClickListener { text = if (text == "Title") "Comments" else "Title" } }
        column.addView(field, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)); column.addView(post); column.addView(title)
        // People who only read see the list at once. It has what happened to other jobs, and that is no news.
        if (screen == "listTrouble") {
            rows[2] = Row(2, "Backup", "Connection failed")
            post.text = "History"
            post.setOnClickListener { app.note("hit history"); column.addView(list, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f)) }
            return slot.addView(column, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        }
        column.addView(list, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        slot.addView(column, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        if (screen == "listKeyboard") {
            app.window.setSoftInputMode(SOFT_INPUT_ADJUST_RESIZE)
            for (i in 3 until 6) rows += guest(i)
        }
        post.setOnClickListener {
            val own = Row(1_000, "Me", field.text.toString()); val top = many
            app.note("hit post")
            field.setText("")
            keyboard.hideSoftInputFromWindow(field.windowToken, 0)
            rows.add(if (top) 0 else rows.size, own)
            shown.notifyDataSetChanged()
            list.scrollToPosition(if (top) 0 else rows.size - 1)
            slot.postDelayed({ after(screen, own, field); app.note("ready $screen") }, ready)
        }
    }

    private fun after(screen: String, own: Row, field: EditText) { when (screen) {
        "listStays" -> Unit
        // The answer of the server has every row once more, and the app draws them all again.
        "listRedraw" -> { val all = rows.toList(); rows.clear(); shown.notifyDataSetChanged(); list.postDelayed({ rows += all; shown.notifyDataSetChanged() }, 300) }
        // The row has got its own id from the server. To the list this is another row, which comes in above the first one that people see.
        "listServer" -> { rows.removeAt(0); shown.notifyItemRemoved(0); rows.add(0, own.copy(id = 2_000)); shown.notifyItemInserted(0) }
        // Other people write, too.
        "listPushed" -> { for (i in 0 until 15) rows.add(0, Row(3_000 + i, "Visitor", "New comment ${'a' + i}")); shown.notifyDataSetChanged() }
        // The app is ready for the next comment, and the keyboard lies on the last row.
        "listKeyboard" -> { field.requestFocus(); keyboard.showSoftInput(field, 0) }
        // The app has not kept it.
        "listLost", "listLostLong", "listLostOne" -> { val i = rows.indexOf(own); rows.removeAt(i); shown.notifyItemRemoved(i) }
        else -> error("unknown screen: $screen")
    } }
}
