import type { AndroidProjectFile } from './types';

export const serviceFiles: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/com/xpro/voice/service/VoiceControlService.kt',
    name: 'VoiceControlService.kt',
    category: 'Services & Speech',
    language: 'kotlin',
    summary: 'Foreground microphone service that runs wake-phrase listening, routes commands, manages safety confirmations, and speaks replies.',
    content: `package com.xpro.voice.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.xpro.voice.MainActivity
import com.xpro.voice.R
import com.xpro.voice.actions.ActionExecutor
import com.xpro.voice.commands.CommandMatcher
import com.xpro.voice.commands.ConfirmationReply
import com.xpro.voice.commands.ContactChoiceAction
import com.xpro.voice.commands.DialogState
import com.xpro.voice.commands.PendingMessage
import com.xpro.voice.commands.VoiceCommand
import com.xpro.voice.data.SettingsRepository
import com.xpro.voice.data.SpeechEngineType
import com.xpro.voice.data.XProRuntimeState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class VoiceControlService : Service() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var settingsRepo: SettingsRepository
    private lateinit var feedback: VoiceFeedback
    private lateinit var executor: ActionExecutor
    private var speechEngine: OfflineSpeechEngine? = null
    private var dialogState: DialogState = DialogState.WaitingForWakeWord

    override fun onCreate() {
        super.onCreate()
        settingsRepo = SettingsRepository(this)
        feedback = VoiceFeedback(this)
        executor = ActionExecutor(this)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopListeningAndSelf()
            return START_NOT_STICKY
        }

        val notification = buildNotification("Listening for wake phrase")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        if (!XProRuntimeState.isListening.value) {
            scope.launch { startEngine() }
        }
        return START_STICKY
    }

    private suspend fun startEngine() {
        val settings = settingsRepo.settingsFlow.first()
        dialogState = DialogState.WaitingForWakeWord
        XProRuntimeState.setListening(true, "Waiting for \\"\${settings.wakePhrase}\\"")

        speechEngine?.release()
        speechEngine = when (settings.engineType) {
            SpeechEngineType.SPEECH_RECOGNIZER -> AndroidOfflineSpeechEngine(
                context = this,
                onResult = { transcript -> handleTranscript(transcript) },
                onError = { message -> XProRuntimeState.setStatus(message) },
            )
            SpeechEngineType.VOSK -> VoskOfflineEngine(
                context = this,
                onResult = { transcript -> handleTranscript(transcript) },
                onError = { message -> XProRuntimeState.setStatus(message) },
            )
        }
        speechEngine?.start()
    }

    private fun handleTranscript(raw: String) {
        scope.launch {
            val settings = settingsRepo.settingsFlow.first()
            val text = raw.trim()
            if (text.isEmpty()) return@launch

            // Allow global safety stop at any time
            if (CommandMatcher.matchCommand(text, settings.customAliases) is VoiceCommand.StopListening) {
                speakAndLog(text, "Roger, stopping X Pro")
                stopListeningAndSelf()
                return@launch
            }

            when (val state = dialogState) {
                is DialogState.WaitingForWakeWord -> {
                    val trailing = CommandMatcher.stripWakePhrase(text, settings.wakePhrase)
                        ?: return@launch
                    if (trailing.isEmpty()) {
                        dialogState = DialogState.WaitingForCommand
                        updateStatus("Listening for command")
                        speak("Yes?")
                    } else {
                        runCommand(trailing, settings.customAliases)
                    }
                }

                is DialogState.WaitingForCommand -> {
                    dialogState = DialogState.WaitingForWakeWord
                    runCommand(text, settings.customAliases)
                }

                is DialogState.AwaitingCallConfirmation -> {
                    when (CommandMatcher.matchConfirmation(text)) {
                        ConfirmationReply.CONFIRM -> {
                            dialogState = DialogState.WaitingForWakeWord
                            val reply = executor.placeCall(state.contact)
                            speakAndLog(text, reply)
                        }
                        ConfirmationReply.CANCEL -> {
                            dialogState = DialogState.WaitingForWakeWord
                            speakAndLog(text, "Call cancelled")
                        }
                        ConfirmationReply.UNKNOWN -> {
                            speak("Say yes to call \${state.contact.displayName}, or cancel")
                        }
                    }
                }

                is DialogState.AwaitingContactChoice -> {
                    val picked = pickContactFromSpeech(text, state.candidates)
                    if (CommandMatcher.matchCommand(text) is VoiceCommand.Cancel) {
                        dialogState = DialogState.WaitingForWakeWord
                        speakAndLog(text, "Cancelled")
                    } else if (picked != null) {
                        when (val next = state.nextAction) {
                            is ContactChoiceAction.Call -> {
                                dialogState = DialogState.AwaitingCallConfirmation(picked)
                                speakAndLog(text, "Call \${picked.displayName}? Say yes to confirm.")
                            }
                            is ContactChoiceAction.Message -> {
                                dialogState = DialogState.AwaitingMessageBody(
                                    PendingMessage(app = next.app, contact = picked, isReply = next.isReply),
                                )
                                speakAndLog(text, "What should I say to \${picked.displayName}?")
                            }
                        }
                    } else {
                        val names = state.candidates.joinToString(" or ") { it.displayName }
                        speak("Which one: \$names?")
                    }
                }

                is DialogState.AwaitingMessageBody -> {
                    if (CommandMatcher.matchCommand(text) is VoiceCommand.Cancel) {
                        dialogState = DialogState.WaitingForWakeWord
                        XProAccessibilityService.instance?.cancelPendingSend()
                        speakAndLog(text, "Message cancelled")
                    } else {
                        val updated = state.pending.copy(body = text)
                        dialogState = DialogState.AwaitingMessageConfirmation(updated)
                        val prompt = "Message to \${updated.contact.displayName} on \${updated.app.displayName}: \${updated.body}. Say send to confirm or cancel."
                        speakAndLog(text, prompt)
                    }
                }

                is DialogState.AwaitingMessageConfirmation -> {
                    when (CommandMatcher.matchConfirmation(text)) {
                        ConfirmationReply.CONFIRM -> {
                            dialogState = DialogState.WaitingForWakeWord
                            val reply = executor.sendConfirmedMessage(state.pending)
                            speakAndLog(text, reply)
                        }
                        ConfirmationReply.CANCEL -> {
                            dialogState = DialogState.WaitingForWakeWord
                            XProAccessibilityService.instance?.cancelPendingSend()
                            speakAndLog(text, "Message cancelled")
                        }
                        ConfirmationReply.UNKNOWN -> {
                            speak("Say send to deliver, or cancel")
                        }
                    }
                }
            }
        }
    }

    private fun runCommand(text: String, aliases: Map<String, String>) {
        when (val cmd = CommandMatcher.matchCommand(text, aliases)) {
            is VoiceCommand.Unknown -> {
                speakAndLog(text, "Say again")
            }
            is VoiceCommand.Cancel -> {
                dialogState = DialogState.WaitingForWakeWord
                speakAndLog(text, "Cancelled")
            }
            is VoiceCommand.StopListening -> {
                speakAndLog(text, "Roger, stopping X Pro")
                stopListeningAndSelf()
            }
            is VoiceCommand.CallContact -> {
                val matches = executor.findContacts(cmd.contactName)
                when (matches.size) {
                    0 -> speakAndLog(text, "No contact found for \${cmd.contactName}")
                    1 -> {
                        val target = matches.first()
                        dialogState = DialogState.AwaitingCallConfirmation(target)
                        speakAndLog(text, "Call \${target.displayName}? Say yes to confirm or cancel.")
                    }
                    else -> {
                        dialogState = DialogState.AwaitingContactChoice(
                            candidates = matches.take(3),
                            nextAction = ContactChoiceAction.Call,
                        )
                        val names = matches.take(3).joinToString(" or ") { it.displayName }
                        speakAndLog(text, "I found multiple contacts: \$names. Which one?")
                    }
                }
            }
            is VoiceCommand.SendMessage -> {
                val matches = executor.findContacts(cmd.contactName)
                when (matches.size) {
                    0 -> speakAndLog(text, "No contact found for \${cmd.contactName}")
                    1 -> {
                        val target = matches.first()
                        dialogState = DialogState.AwaitingMessageBody(
                            PendingMessage(app = cmd.app, contact = target),
                        )
                        speakAndLog(text, "What should I say?")
                    }
                    else -> {
                        dialogState = DialogState.AwaitingContactChoice(
                            candidates = matches.take(3),
                            nextAction = ContactChoiceAction.Message(cmd.app),
                        )
                        val names = matches.take(3).joinToString(" or ") { it.displayName }
                        speakAndLog(text, "There are two or more contacts: \$names. Which one?")
                    }
                }
            }
            is VoiceCommand.ReplyMessage -> {
                val unread = MessageNotificationListener.findLatestFrom(cmd.contactName)
                if (unread == null) {
                    speakAndLog(text, "No unread message from \${cmd.contactName}")
                } else {
                    val contact = com.xpro.voice.commands.ContactMatch(unread.sender, "")
                    dialogState = DialogState.AwaitingMessageBody(
                        PendingMessage(app = unread.app, contact = contact, isReply = true),
                    )
                    speakAndLog(text, "What should I say back to \${unread.sender}?")
                }
            }
            else -> {
                val reply = executor.execute(cmd)
                speakAndLog(text, reply)
            }
        }
    }

    private fun pickContactFromSpeech(
        speech: String,
        candidates: List<com.xpro.voice.commands.ContactMatch>,
    ): com.xpro.voice.commands.ContactMatch? {
        val norm = CommandMatcher.normalize(speech)
        if (norm.contains("first") || norm == "one" || norm == "1") return candidates.getOrNull(0)
        if (norm.contains("second") || norm == "two" || norm == "2") return candidates.getOrNull(1)
        if (norm.contains("third") || norm == "three" || norm == "3") return candidates.getOrNull(2)
        return candidates.firstOrNull { CommandMatcher.normalize(it.displayName).contains(norm) }
    }

    private fun speak(message: String) {
        speechEngine?.pause()
        feedback.speak(message) {
            speechEngine?.resume()
        }
    }

    private fun speakAndLog(command: String, reply: String) {
        XProRuntimeState.addLog(command, reply)
        updateStatus(reply)
        speak(reply)
    }

    private fun updateStatus(status: String) {
        XProRuntimeState.setStatus(status)
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(NOTIFICATION_ID, buildNotification(status))
    }

    private fun stopListeningAndSelf() {
        dialogState = DialogState.WaitingForWakeWord
        speechEngine?.release()
        speechEngine = null
        XProRuntimeState.setListening(false, "Stopped")
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.listening_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = getString(R.string.listening_channel_description)
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    private fun buildNotification(status: String): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE,
        )
        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, VoiceControlService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("X Pro offline listener")
            .setContentText(status)
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(0, "Stop", stopIntent)
            .build()
    }

    override fun onDestroy() {
        speechEngine?.release()
        feedback.release()
        scope.cancel()
        XProRuntimeState.setListening(false, "Stopped")
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val CHANNEL_ID = "xpro_listening_channel"
        private const val NOTIFICATION_ID = 1042
        const val ACTION_STOP = "com.xpro.voice.action.STOP"

        fun start(context: Context) {
            val intent = Intent(context, VoiceControlService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.startService(
                Intent(context, VoiceControlService::class.java).apply { action = ACTION_STOP },
            )
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/service/OfflineSpeechEngine.kt',
    name: 'OfflineSpeechEngine.kt',
    category: 'Services & Speech',
    language: 'kotlin',
    summary: 'Shared interface plus Android SpeechRecognizer implementation locked to offline recognition.',
    content: `package com.xpro.voice.service

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

interface OfflineSpeechEngine {
    fun start()
    fun pause()
    fun resume()
    fun release()
}

class AndroidOfflineSpeechEngine(
    private val context: Context,
    private val onResult: (String) -> Unit,
    private val onError: (String) -> Unit,
) : OfflineSpeechEngine {

    private val mainHandler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var active = false
    private var paused = false

    private val listenIntent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
        putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
    }

    override fun start() {
        active = true
        paused = false
        mainHandler.post { initAndListen() }
    }

    override fun pause() {
        paused = true
        mainHandler.post { recognizer?.stopListening() }
    }

    override fun resume() {
        paused = false
        if (active) scheduleRestart(250L)
    }

    override fun release() {
        active = false
        mainHandler.removeCallbacksAndMessages(null)
        mainHandler.post {
            recognizer?.destroy()
            recognizer = null
        }
    }

    private fun initAndListen() {
        if (!active || paused) return
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            onError("Offline SpeechRecognizer unavailable. Switch to Vosk in Settings.")
            return
        }
        if (recognizer == null) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
                setRecognitionListener(listener)
            }
        }
        recognizer?.startListening(listenIntent)
    }

    private fun scheduleRestart(delayMs: Long) {
        mainHandler.removeCallbacksAndMessages(null)
        mainHandler.postDelayed({ initAndListen() }, delayMs)
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) = Unit
        override fun onBeginningOfSpeech() = Unit
        override fun onRmsChanged(rmsdB: Float) = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit
        override fun onPartialResults(partialResults: Bundle?) = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit

        override fun onResults(results: Bundle?) {
            val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            val best = matches?.firstOrNull()
            if (!best.isNullOrBlank()) {
                onResult(best)
            }
            if (active && !paused) scheduleRestart(300L)
        }

        override fun onError(error: Int) {
            if (!active || paused) return
            when (error) {
                SpeechRecognizer.ERROR_NO_MATCH,
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT,
                -> scheduleRestart(300L)
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> scheduleRestart(700L)
                else -> {
                    onError("Speech engine paused (code \$error). Retrying offline...")
                    scheduleRestart(1000L)
                }
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/service/VoskOfflineEngine.kt',
    name: 'VoskOfflineEngine.kt',
    category: 'Services & Speech',
    language: 'kotlin',
    summary: 'Drop-in offline Vosk speech adapter for devices where Android SpeechRecognizer is unreliable.',
    content: `package com.xpro.voice.service

import android.content.Context
import java.io.File

/**
 * Optional Vosk offline adapter.
 *
 * To activate:
 *   1. Download vosk-model-small-en-us-0.15 and extract to app/src/main/assets/model-en-us/
 *   2. Uncomment implementation(libs.vosk.android) in app/build.gradle.kts
 *   3. Replace the TODO block below with:
 *        val model = StorageService.unpack(context, "model-en-us", "model")
 *        val rec = Recognizer(model, 16000.0f)
 *        val speechService = SpeechService(rec, 16000.0f)
 *        speechService.startListening(listener)
 *   4. Parse the JSON "text" field from onFinalResult and pass to onResult(text).
 */
class VoskOfflineEngine(
    private val context: Context,
    private val onResult: (String) -> Unit,
    private val onError: (String) -> Unit,
) : OfflineSpeechEngine {

    private var paused = false

    override fun start() {
        val modelDir = File(context.filesDir, "model-en-us")
        val assetPresent = runCatching {
            context.assets.list("model-en-us")?.isNotEmpty() == true
        }.getOrDefault(false)

        if (!modelDir.exists() && !assetPresent) {
            onError("Vosk model missing. Extract model-en-us into app/src/main/assets/ and rebuild.")
            return
        }
        onError("Vosk dependency is commented out in app/build.gradle.kts. Enable it to start streaming.")
    }

    override fun pause() {
        paused = true
    }

    override fun resume() {
        paused = false
    }

    override fun release() {
        paused = true
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/service/VoiceFeedback.kt',
    name: 'VoiceFeedback.kt',
    category: 'Services & Speech',
    language: 'kotlin',
    summary: 'Offline Android TextToSpeech wrapper that pauses recognition while X Pro speaks replies.',
    content: `package com.xpro.voice.service

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

class VoiceFeedback(context: Context) {

    private var ready = false
    private val callbacks = ConcurrentHashMap<String, () -> Unit>()

    private val tts = TextToSpeech(context.applicationContext) { status ->
        if (status == TextToSpeech.SUCCESS) {
            ready = true
            ttsRef?.language = Locale.getDefault()
            ttsRef?.setSpeechRate(1.02f)
        }
    }

    private var ttsRef: TextToSpeech? = tts

    init {
        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) = Unit
            override fun onDone(utteranceId: String?) {
                utteranceId?.let { callbacks.remove(it)?.invoke() }
            }

            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                utteranceId?.let { callbacks.remove(it)?.invoke() }
            }
        })
    }

    fun speak(message: String, onFinished: () -> Unit = {}) {
        if (!ready) {
            onFinished()
            return
        }
        val id = UUID.randomUUID().toString()
        callbacks[id] = onFinished
        tts.speak(message, TextToSpeech.QUEUE_FLUSH, null, id)
    }

    fun release() {
        callbacks.clear()
        tts.stop()
        tts.shutdown()
        ttsRef = null
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/service/XProAccessibilityService.kt',
    name: 'XProAccessibilityService.kt',
    category: 'Services & Speech',
    language: 'kotlin',
    summary: 'Handles Home, Back, Recents, Scroll gestures, Screenshots (API 28+), and confirmed WhatsApp/Messenger typing & send.',
    content: `package com.xpro.voice.service

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.os.Build
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

class XProAccessibilityService : AccessibilityService() {

    private var pendingPackage: String? = null
    private var pendingText: String? = null

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = pendingPackage ?: return
        val message = pendingText ?: return
        if (event?.packageName?.toString() != pkg) return

        val root = rootInActiveWindow ?: return
        val inputNode = findEditableInput(root) ?: return

        val args = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, message)
        }
        val filled = inputNode.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        if (!filled) return

        val sendNode = findSendButton(root)
        if (sendNode != null) {
            sendNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            cancelPendingSend()
        }
    }

    override fun onInterrupt() = Unit

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    fun queueMessageAutoSend(targetPackage: String, text: String) {
        pendingPackage = targetPackage
        pendingText = text
    }

    fun cancelPendingSend() {
        pendingPackage = null
        pendingText = null
    }

    fun goHome(): Boolean = performGlobalAction(GLOBAL_ACTION_HOME)

    fun goBack(): Boolean = performGlobalAction(GLOBAL_ACTION_BACK)

    fun closeCurrentApp(): Boolean {
        // Opens Recents so the app switcher closes/suspends the active task.
        return performGlobalAction(GLOBAL_ACTION_RECENTS)
    }

    fun takeScreenshot(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            performGlobalAction(GLOBAL_ACTION_TAKE_SCREENSHOT)
        } else {
            false
        }
    }

    fun scrollDown(): Boolean = performVerticalSwipe(fromRatio = 0.75f, toRatio = 0.25f)

    fun scrollUp(): Boolean = performVerticalSwipe(fromRatio = 0.25f, toRatio = 0.75f)

    private fun performVerticalSwipe(fromRatio: Float, toRatio: Float): Boolean {
        val metrics = resources.displayMetrics
        val x = metrics.widthPixels * 0.5f
        val path = Path().apply {
            moveTo(x, metrics.heightPixels * fromRatio)
            lineTo(x, metrics.heightPixels * toRatio)
        }
        val stroke = GestureDescription.StrokeDescription(path, 0L, 280L)
        return dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
    }

    private fun findEditableInput(node: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        if (node.isEditable && node.className?.contains("EditText") == true) return node
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            val found = findEditableInput(child)
            if (found != null) return found
        }
        return null
    }

    private fun findSendButton(node: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        val desc = node.contentDescription?.toString()?.lowercase().orEmpty()
        val text = node.text?.toString()?.lowercase().orEmpty()
        if (node.isClickable && (desc == "send" || desc.contains("send message") || text == "send")) {
            return node
        }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            val found = findSendButton(child)
            if (found != null) return found
        }
        return null
    }

    companion object {
        @Volatile
        var instance: XProAccessibilityService? = null
            private set
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/service/MessageNotificationListener.kt',
    name: 'MessageNotificationListener.kt',
    category: 'Services & Speech',
    language: 'kotlin',
    summary: 'Captures latest unread SMS, WhatsApp, and Messenger notifications for "read my messages" and "reply to [name]".',
    content: `package com.xpro.voice.service

import android.app.Notification
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.xpro.voice.commands.CommandMatcher
import com.xpro.voice.commands.MessagingApp
import java.util.concurrent.CopyOnWriteArrayList

data class UnreadMessage(
    val sender: String,
    val text: String,
    val app: MessagingApp,
    val timestamp: Long,
    val replyAction: Notification.Action? = null,
)

class MessageNotificationListener : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val pkg = sbn?.packageName ?: return
        val app = when {
            pkg == MessagingApp.WHATSAPP.packageName -> MessagingApp.WHATSAPP
            pkg == MessagingApp.MESSENGER.packageName -> MessagingApp.MESSENGER
            pkg.contains("messaging") || pkg.contains("mms") || pkg.contains("sms") -> MessagingApp.SMS
            else -> return
        }

        val extras = sbn.notification.extras ?: return
        val sender = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: return
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: return
        val replyAction = sbn.notification.actions?.firstOrNull { !it.remoteInputs.isNullOrEmpty() }

        inbox.removeAll { it.sender.equals(sender, ignoreCase = true) && it.app == app }
        inbox.add(
            0,
            UnreadMessage(
                sender = sender,
                text = text,
                app = app,
                timestamp = sbn.postTime,
                replyAction = replyAction,
            ),
        )
        while (inbox.size > 20) inbox.removeAt(inbox.lastIndex)
    }

    companion object {
        private val inbox = CopyOnWriteArrayList<UnreadMessage>()

        fun getLatest(limit: Int = 5): List<UnreadMessage> = inbox.take(limit)

        fun findLatestFrom(name: String): UnreadMessage? {
            val target = CommandMatcher.normalize(name)
            return inbox.firstOrNull { CommandMatcher.normalize(it.sender).contains(target) }
        }

        fun sendInlineReply(context: Context, message: UnreadMessage, replyBody: String): Boolean {
            val action = message.replyAction ?: return false
            val remoteInputs = action.remoteInputs ?: return false
            val intent = Intent()
            val bundle = Bundle()
            for (input in remoteInputs) {
                bundle.putCharSequence(input.resultKey, replyBody)
            }
            RemoteInput.addResultsToIntent(remoteInputs, intent, bundle)
            return runCatching {
                action.actionIntent.send(context, 0, intent)
                true
            }.getOrDefault(false)
        }
    }
}
`,
  },
];
