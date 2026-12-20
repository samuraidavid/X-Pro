import type { AndroidProjectFile } from './types';

export const actionsAndDataFiles: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/com/xpro/voice/actions/ActionExecutor.kt',
    name: 'ActionExecutor.kt',
    category: 'Actions & Data',
    language: 'kotlin',
    summary: 'Executes matched commands via Android intents, media keys, AudioManager, CameraManager torch, Contacts, SMS, and Accessibility.',
    content: `package com.xpro.voice.actions

import android.annotation.SuppressLint
import android.app.SearchManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.provider.ContactsContract
import android.provider.MediaStore
import android.telephony.SmsManager
import android.view.KeyEvent
import com.xpro.voice.commands.ContactMatch
import com.xpro.voice.commands.MediaAction
import com.xpro.voice.commands.MessagingApp
import com.xpro.voice.commands.PendingMessage
import com.xpro.voice.commands.VoiceCommand
import com.xpro.voice.commands.VolumeAction
import com.xpro.voice.service.MessageNotificationListener
import com.xpro.voice.service.XProAccessibilityService
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class ActionExecutor(private val context: Context) {

    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val cameraManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager

    fun execute(command: VoiceCommand): String = when (command) {
        is VoiceCommand.OpenApp -> openInstalledApp(command.targetName)
        is VoiceCommand.CloseApp -> {
            val ok = XProAccessibilityService.instance?.closeCurrentApp() == true
            if (ok) "Roger, closing app" else "Enable X Pro Accessibility service first"
        }
        is VoiceCommand.GoHome -> {
            val ok = XProAccessibilityService.instance?.goHome() == true
            if (ok) "Roger, going home" else "Enable X Pro Accessibility service first"
        }
        is VoiceCommand.GoBack -> {
            val ok = XProAccessibilityService.instance?.goBack() == true
            if (ok) "Roger, going back" else "Enable X Pro Accessibility service first"
        }
        is VoiceCommand.ScrollDown -> {
            val ok = XProAccessibilityService.instance?.scrollDown() == true
            if (ok) "Roger, scrolling down" else "Enable X Pro Accessibility service first"
        }
        is VoiceCommand.ScrollUp -> {
            val ok = XProAccessibilityService.instance?.scrollUp() == true
            if (ok) "Roger, scrolling up" else "Enable X Pro Accessibility service first"
        }
        is VoiceCommand.TakeScreenshot -> {
            val ok = XProAccessibilityService.instance?.takeScreenshot() == true
            if (ok) "Roger, taking screenshot" else "Screenshot requires Accessibility service on Android 9+"
        }
        is VoiceCommand.SetFlashlight -> setTorch(command.enabled)
        is VoiceCommand.TellTime -> {
            val formatted = SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date())
            "It is \$formatted"
        }
        is VoiceCommand.MediaControl -> sendMediaKey(command.action)
        is VoiceCommand.VolumeControl -> adjustVolume(command.action)
        is VoiceCommand.SearchYouTube -> searchYouTube(command.query)
        is VoiceCommand.PlaySongOnSpotify -> playOnSpotify(command.query)
        is VoiceCommand.ReadMessages -> readLatestMessages()
        else -> "Say again"
    }

    private fun openInstalledApp(targetName: String): String {
        val pm = context.packageManager
        val wanted = targetName.lowercase(Locale.ROOT).trim()
        val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = pm.queryIntentActivities(launcherIntent, PackageManager.MATCH_ALL)

        val match = apps.firstOrNull {
            it.loadLabel(pm).toString().lowercase(Locale.ROOT) == wanted
        } ?: apps.firstOrNull {
            it.loadLabel(pm).toString().lowercase(Locale.ROOT).contains(wanted)
        } ?: return "Could not find \$targetName"

        val launch = pm.getLaunchIntentForPackage(match.activityInfo.packageName)
            ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ?: return "Could not open \$targetName"

        context.startActivity(launch)
        return "Roger, opening \${match.loadLabel(pm)}"
    }

    @SuppressLint("MissingPermission")
    fun findContacts(nameQuery: String): List<ContactMatch> {
        val query = nameQuery.trim()
        val results = mutableListOf<ContactMatch>()
        val seen = mutableSetOf<String>()
        val cursor = context.contentResolver.query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER,
            ),
            "\${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} LIKE ?",
            arrayOf("%\$query%"),
            null,
        ) ?: return emptyList()

        cursor.use { c ->
            while (c.moveToNext()) {
                val name = c.getString(0)?.trim().orEmpty()
                val phone = c.getString(1)?.replace(Regex("\\\\s+"), "").orEmpty()
                val key = "\${name.lowercase(Locale.ROOT)}:\$phone"
                if (name.isNotEmpty() && phone.isNotEmpty() && seen.add(key)) {
                    results.add(ContactMatch(name, phone))
                }
            }
        }
        return results
    }

    @SuppressLint("MissingPermission")
    fun placeCall(contact: ContactMatch): String {
        val intent = Intent(Intent.ACTION_CALL).apply {
            data = Uri.parse("tel:\${Uri.encode(contact.phoneNumber)}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return runCatching {
            context.startActivity(intent)
            "Roger, calling \${contact.displayName}"
        }.getOrElse {
            "Call permission is required to place calls"
        }
    }

    fun sendConfirmedMessage(pending: PendingMessage): String {
        if (pending.isReply) {
            val unread = MessageNotificationListener.findLatestFrom(pending.contact.displayName)
            if (unread != null && MessageNotificationListener.sendInlineReply(context, unread, pending.body)) {
                return "Roger, replied to \${pending.contact.displayName} on \${pending.app.displayName}"
            }
        }

        return when (pending.app) {
            MessagingApp.SMS -> sendSms(pending.contact, pending.body)
            MessagingApp.WHATSAPP -> sendViaAccessibilityApp(
                MessagingApp.WHATSAPP,
                pending.contact,
                pending.body,
            )
            MessagingApp.MESSENGER -> sendViaAccessibilityApp(
                MessagingApp.MESSENGER,
                pending.contact,
                pending.body,
            )
        }
    }

    private fun sendSms(contact: ContactMatch, body: String): String {
        return runCatching {
            val smsManager = context.getSystemService(SmsManager::class.java)
            smsManager.sendTextMessage(contact.phoneNumber, null, body, null, null)
            "Roger, SMS sent to \${contact.displayName}"
        }.getOrElse {
            "SMS permission is required to send text messages"
        }
    }

    private fun sendViaAccessibilityApp(
        app: MessagingApp,
        contact: ContactMatch,
        body: String,
    ): String {
        val a11y = XProAccessibilityService.instance
            ?: return "Enable X Pro Accessibility service to send via \${app.displayName}"
        val pkg = app.packageName ?: return "Unsupported messaging app"

        a11y.queueMessageAutoSend(pkg, body)

        val openIntent = if (app == MessagingApp.WHATSAPP) {
            val digits = contact.phoneNumber.filter { it.isDigit() }
            Intent(Intent.ACTION_VIEW, Uri.parse("https://api.whatsapp.com/send?phone=\$digits"))
                .setPackage(pkg)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        } else {
            context.packageManager.getLaunchIntentForPackage(pkg)
                ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        return runCatching {
            if (openIntent != null) {
                context.startActivity(openIntent)
                "Roger, sending to \${contact.displayName} on \${app.displayName}"
            } else {
                a11y.cancelPendingSend()
                "\${app.displayName} is not installed"
            }
        }.getOrElse {
            a11y.cancelPendingSend()
            "Could not open \${app.displayName}"
        }
    }

    private fun readLatestMessages(): String {
        val items = MessageNotificationListener.getLatest(3)
        if (items.isEmpty()) return "You have no unread messages"
        return items.joinToString(". ") { msg ->
            "\${msg.app.displayName} from \${msg.sender}: \${msg.text}"
        }
    }

    private fun sendMediaKey(action: MediaAction): String {
        val code = when (action) {
            MediaAction.PLAY -> KeyEvent.KEYCODE_MEDIA_PLAY
            MediaAction.PAUSE -> KeyEvent.KEYCODE_MEDIA_PAUSE
            MediaAction.NEXT -> KeyEvent.KEYCODE_MEDIA_NEXT
            MediaAction.PREVIOUS -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
        }
        audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
        audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
        return when (action) {
            MediaAction.PLAY -> "Roger, playing"
            MediaAction.PAUSE -> "Roger, paused"
            MediaAction.NEXT -> "Roger, next track"
            MediaAction.PREVIOUS -> "Roger, previous track"
        }
    }

    private fun adjustVolume(action: VolumeAction): String = when (action) {
        VolumeAction.UP -> {
            audioManager.adjustStreamVolume(
                AudioManager.STREAM_MUSIC,
                AudioManager.ADJUST_RAISE,
                AudioManager.FLAG_SHOW_UI,
            )
            "Roger, volume up"
        }
        VolumeAction.DOWN -> {
            audioManager.adjustStreamVolume(
                AudioManager.STREAM_MUSIC,
                AudioManager.ADJUST_LOWER,
                AudioManager.FLAG_SHOW_UI,
            )
            "Roger, volume down"
        }
        VolumeAction.MUTE -> {
            audioManager.adjustStreamVolume(
                AudioManager.STREAM_MUSIC,
                AudioManager.ADJUST_MUTE,
                AudioManager.FLAG_SHOW_UI,
            )
            "Roger, muted"
        }
    }

    private fun searchYouTube(query: String): String {
        val intent = Intent(Intent.ACTION_SEARCH).apply {
            setPackage("com.google.android.youtube")
            putExtra("query", query)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return runCatching {
            context.startActivity(intent)
            "Roger, searching YouTube for \$query"
        }.getOrElse {
            "YouTube is not installed"
        }
    }

    private fun playOnSpotify(query: String): String {
        val intent = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).apply {
            setPackage("com.spotify.music")
            putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")
            putExtra(SearchManager.QUERY, query)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return runCatching {
            context.startActivity(intent)
            "Roger, playing \$query on Spotify"
        }.getOrElse {
            "Spotify is not installed"
        }
    }

    private fun setTorch(enabled: Boolean): String {
        val cameraId = cameraManager.cameraIdList.firstOrNull { id ->
            cameraManager.getCameraCharacteristics(id)
                .get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        } ?: return "No flashlight available on this device"

        return runCatching {
            cameraManager.setTorchMode(cameraId, enabled)
            if (enabled) "Roger, flashlight on" else "Roger, flashlight off"
        }.getOrElse {
            "Could not toggle flashlight"
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/data/SettingsRepository.kt',
    name: 'SettingsRepository.kt',
    category: 'Actions & Data',
    language: 'kotlin',
    summary: 'Persists wake phrase, custom app aliases ("music" -> "Spotify"), first-launch flag, and speech engine preference via DataStore.',
    content: `package com.xpro.voice.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "xpro_settings")

enum class SpeechEngineType { SPEECH_RECOGNIZER, VOSK }

data class XProSettings(
    val wakePhrase: String = "Hey X Pro",
    val customAliases: Map<String, String> = mapOf("music" to "Spotify"),
    val engineType: SpeechEngineType = SpeechEngineType.SPEECH_RECOGNIZER,
    val setupCompleted: Boolean = false,
)

class SettingsRepository(private val context: Context) {

    private val wakeKey = stringPreferencesKey("wake_phrase")
    private val aliasesKey = stringPreferencesKey("custom_aliases")
    private val engineKey = stringPreferencesKey("speech_engine")
    private val setupKey = booleanPreferencesKey("setup_completed")

    val settingsFlow: Flow<XProSettings> = context.dataStore.data.map { prefs ->
        XProSettings(
            wakePhrase = prefs[wakeKey] ?: "Hey X Pro",
            customAliases = decodeAliases(prefs[aliasesKey]),
            engineType = runCatching {
                SpeechEngineType.valueOf(prefs[engineKey] ?: SpeechEngineType.SPEECH_RECOGNIZER.name)
            }.getOrDefault(SpeechEngineType.SPEECH_RECOGNIZER),
            setupCompleted = prefs[setupKey] ?: false,
        )
    }

    suspend fun setWakePhrase(phrase: String) {
        context.dataStore.edit { it[wakeKey] = phrase.trim().ifEmpty { "Hey X Pro" } }
    }

    suspend fun setEngineType(engine: SpeechEngineType) {
        context.dataStore.edit { it[engineKey] = engine.name }
    }

    suspend fun setSetupCompleted(completed: Boolean) {
        context.dataStore.edit { it[setupKey] = completed }
    }

    suspend fun saveAlias(spokenAlias: String, appName: String) {
        val key = spokenAlias.trim().lowercase()
        val value = appName.trim()
        if (key.isEmpty() || value.isEmpty()) return
        context.dataStore.edit { prefs ->
            val current = decodeAliases(prefs[aliasesKey]).toMutableMap()
            current[key] = value
            prefs[aliasesKey] = encodeAliases(current)
        }
    }

    suspend fun removeAlias(spokenAlias: String) {
        context.dataStore.edit { prefs ->
            val current = decodeAliases(prefs[aliasesKey]).toMutableMap()
            current.remove(spokenAlias.lowercase())
            prefs[aliasesKey] = encodeAliases(current)
        }
    }

    private fun encodeAliases(map: Map<String, String>): String =
        map.entries.joinToString("\\n") { "\${it.key}=\${it.value}" }

    private fun decodeAliases(raw: String?): Map<String, String> {
        if (raw.isNullOrBlank()) return mapOf("music" to "Spotify")
        return raw.lines()
            .mapNotNull { line ->
                val parts = line.split("=", limit = 2)
                if (parts.size == 2) parts[0].trim().lowercase() to parts[1].trim() else null
            }
            .toMap()
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/data/XProRuntimeState.kt',
    name: 'XProRuntimeState.kt',
    category: 'Actions & Data',
    language: 'kotlin',
    summary: 'In-memory StateFlows syncing live listening status and scrolling command history between service and Compose UI.',
    content: `package com.xpro.voice.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class CommandLogEntry(
    val timestamp: String,
    val command: String,
    val reply: String,
)

object XProRuntimeState {
    private val _isListening = MutableStateFlow(false)
    val isListening: StateFlow<Boolean> = _isListening.asStateFlow()

    private val _status = MutableStateFlow("Tap to start listening")
    val status: StateFlow<String> = _status.asStateFlow()

    private val _logs = MutableStateFlow<List<CommandLogEntry>>(emptyList())
    val logs: StateFlow<List<CommandLogEntry>> = _logs.asStateFlow()

    fun setListening(listening: Boolean, statusMessage: String) {
        _isListening.value = listening
        _status.value = statusMessage
    }

    fun setStatus(message: String) {
        _status.value = message
    }

    fun addLog(command: String, reply: String) {
        val time = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
        _logs.value = (listOf(CommandLogEntry(time, command, reply)) + _logs.value).take(40)
    }

    fun clearLogs() {
        _logs.value = emptyList()
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/xpro/voice/XProApplication.kt',
    name: 'XProApplication.kt',
    category: 'Actions & Data',
    language: 'kotlin',
    summary: 'Application entry point holding the shared SettingsRepository.',
    content: `package com.xpro.voice

import android.app.Application
import com.xpro.voice.data.SettingsRepository

class XProApplication : Application() {
    lateinit var settingsRepository: SettingsRepository
        private set

    override fun onCreate() {
        super.onCreate()
        settingsRepository = SettingsRepository(this)
    }
}
`,
  },
];
