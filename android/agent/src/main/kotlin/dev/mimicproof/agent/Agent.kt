package dev.mimicproof.agent

import android.app.Instrumentation
import android.net.LocalServerSocket
import android.net.LocalSocket
import android.os.Bundle
import android.os.Process
import org.json.JSONObject
import java.io.BufferedReader
import java.security.MessageDigest

/**
 * Reads the screen and sends input on the device. The engine on the PC does the deciding and waiting.
 *
 * It uses an abstract Unix socket and opens no TCP port. Two things are checked for every connection:
 * 1. the other side is adb (its uid is shell or root)
 * 2. the token in the first line is the token of this session
 */
class Agent : Instrumentation() {
    private lateinit var args: Bundle

    override fun onCreate(arguments: Bundle) {
        super.onCreate(arguments)
        args = arguments
        start()
    }

    override fun onStart() {
        val token = requireNotNull(args.getString("token")) { "token is required" }
        val name = requireNotNull(args.getString("socket")) { "socket is required" }
        val screen = Screen(uiAutomation)
        val server = LocalServerSocket(name)
        try {
            sendStatus(1, Bundle().apply { putString("mimicproof", "ready") })
            while (true) {
                val done = server.accept().use { serve(it, token, screen) }
                if (done) break
            }
        } finally {
            server.close()
        }
        finish(0, Bundle())
    }

    /** One line of answer for each line of request. Returns true on a close request. */
    private fun serve(socket: LocalSocket, token: String, screen: Screen): Boolean {
        if (socket.peerCredentials.uid !in setOf(Process.SHELL_UID, 0)) return false
        val input = socket.inputStream.bufferedReader()
        val output = socket.outputStream.bufferedWriter()
        fun send(o: JSONObject) { output.write(o.toString()); output.write("\n"); output.flush() }
        if (!sameToken(input.readLine(), token)) return false
        send(JSONObject().put("ok", true))
        while (true) {
            val line = readLine(input) ?: return false
            val request = JSONObject(line)
            val method = request.getString("method")
            val reply = JSONObject().put("id", request.getInt("id"))
            try {
                reply.put("result", if (method == "close") JSONObject() else screen.handle(method, request.optJSONObject("params") ?: JSONObject()))
            } catch (e: Exception) {
                reply.put("error", "${e.javaClass.simpleName}: ${e.message}")
            }
            send(reply)
            if (method == "close") return true
        }
    }

    private fun readLine(input: BufferedReader): String? = try { input.readLine() } catch (_: java.io.IOException) { null }

    private fun sameToken(given: String?, token: String) =
        given != null && MessageDigest.isEqual(given.toByteArray(), token.toByteArray())
}
