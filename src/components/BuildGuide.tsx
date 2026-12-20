import { useState } from 'react';
import { ArrowRight, Check, Copy, Download } from 'lucide-react';

interface BuildGuideProps {
  onDownloadZip: () => void;
  onOpenCommandMatcher: () => void;
}

const BUILD_COMMANDS = [
  {
    id: 'debug',
    label: 'Build debug APK from terminal',
    command: './gradlew assembleDebug',
    note: 'Outputs app/build/outputs/apk/debug/app-debug.apk',
  },
  {
    id: 'install',
    label: 'Install directly onto a connected Android phone',
    command: 'adb install -r app/build/outputs/apk/debug/app-debug.apk',
    note: 'Requires USB debugging enabled in Developer Options.',
  },
  {
    id: 'verify',
    label: 'Verify no INTERNET permission exists in the APK',
    command: 'aapt dump permissions app/build/outputs/apk/debug/app-debug.apk | grep INTERNET',
    note: 'Should print nothing, confirming offline-only execution.',
  },
];

const PERMISSION_MATRIX = [
  {
    permission: 'RECORD_AUDIO',
    purpose: 'Offline wake-phrase and command listening inside the foreground service.',
    grant: 'Runtime dialog on Step 1',
  },
  {
    permission: 'FOREGROUND_SERVICE_MICROPHONE',
    purpose: 'Keeps microphone listening alive when the screen is off or you switch apps.',
    grant: 'Manifest (Android 14+)',
  },
  {
    permission: 'POST_NOTIFICATIONS',
    purpose: 'Displays the persistent listening notification with a quick Stop action.',
    grant: 'Runtime dialog (Android 13+)',
  },
  {
    permission: 'QUERY_ALL_PACKAGES',
    purpose: 'Reads installed app labels so commands like “open Spotify” resolve locally.',
    grant: 'Manifest',
  },
  {
    permission: 'READ_CONTACTS & CALL_PHONE',
    purpose: 'Looks up contacts and starts calls only after spoken “yes” confirmation.',
    grant: 'Runtime dialogs',
  },
  {
    permission: 'SEND_SMS',
    purpose: 'Sends plain text messages after read-back and “send” confirmation.',
    grant: 'Runtime dialog',
  },
  {
    permission: 'Accessibility Service',
    purpose: 'Back, Home, Recents, Scroll, Screenshot (API 28+), and WhatsApp/Messenger auto-send.',
    grant: 'Android Settings → Accessibility',
  },
  {
    permission: 'Notification Access',
    purpose: 'Powers “read my messages” and “reply to [name]” using active notifications.',
    grant: 'Android Settings → Notification Access',
  },
];

export function BuildGuide({ onDownloadZip, onOpenCommandMatcher }: BuildGuideProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-10 flex flex-col gap-4 border-b border-[#233044] pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-balance text-3xl font-bold tracking-tight text-slate-100">
            Build and Install the X Pro APK
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
            Everything in the downloadable ZIP is a complete Kotlin and Jetpack Compose project
            targeting Android 8.0 (API 26) through Android 15 (API 35) with zero internet permissions.
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-[#17202E] px-4 py-2.5 text-sm font-medium text-sky-400 border border-[#233044] transition-colors hover:border-sky-400/60 hover:text-sky-300 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          Download XPro ZIP
        </button>
      </div>

      <section className="mb-12 space-y-6">
        <h2 className="text-xl font-semibold text-slate-100">01. Open and compile in Android Studio</h2>
        <ol className="space-y-4 text-sm leading-relaxed text-slate-300">
          <li className="border-b border-[#1E293B] pb-4">
            <span className="font-semibold text-slate-100">Extract the project.</span> Unzip{' '}
            <code className="font-mono text-xs text-sky-300">XPro-Android-Project.zip</code> and
            open the <code className="font-mono text-xs text-sky-300">XPro</code> folder in{' '}
            <strong className="font-medium text-slate-100">Android Studio Ladybug (2024.2+)</strong>{' '}
            with JDK 17 configured.
          </li>
          <li className="border-b border-[#1E293B] pb-4">
            <span className="font-semibold text-slate-100">Sync Gradle.</span> Android Studio will
            automatically fetch Compose, Material 3, Navigation, and DataStore from Maven using{' '}
            <code className="font-mono text-xs text-sky-300">gradle/libs.versions.toml</code>.
          </li>
          <li className="border-b border-[#1E293B] pb-4">
            <span className="font-semibold text-slate-100">Generate the APK.</span> Choose{' '}
            <strong className="font-medium text-slate-100">
              Build → Build Bundle(s) / APK(s) → Build APK(s)
            </strong>{' '}
            in the menu bar, or use the Gradle commands below.
          </li>
        </ol>

        <div className="space-y-3 pt-2">
          {BUILD_COMMANDS.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#233044] bg-[#111722] p-4"
            >
              <div className="mb-2 flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-slate-300">{item.label}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(item.id, item.command)}
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-sky-400 transition-colors hover:bg-sky-400/10 cursor-pointer whitespace-nowrap shrink-0"
                  aria-label={`Copy command: ${item.label}`}
                >
                  {copiedId === item.id ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto font-mono text-xs text-sky-300">
                <code>{item.command}</code>
              </pre>
              <p className="mt-2 text-xs text-slate-500">{item.note}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-12 space-y-4">
        <h2 className="text-xl font-semibold text-slate-100">
          02. Enable offline speech recognition (or switch to Vosk)
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[#233044] bg-[#111722] p-5">
            <h3 className="text-sm font-semibold text-slate-100">Android SpeechRecognizer</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              X Pro requests <code className="font-mono text-xs text-sky-300">EXTRA_PREFER_OFFLINE</code>.
              Before turning off Wi-Fi, download your language pack under{' '}
              <strong className="font-medium text-slate-200">
                Settings → System → Speech → Offline speech recognition
              </strong>{' '}
              (or Google app Voice Settings on Pixel/Samsung phones).
            </p>
          </div>
          <div className="rounded-xl border border-[#233044] bg-[#111722] p-5">
            <h3 className="text-sm font-semibold text-slate-100">Vosk offline model fallback</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              If your device stops continuous <code className="font-mono text-xs text-sky-300">SpeechRecognizer</code>{' '}
              sessions, unpack <code className="font-mono text-xs text-sky-300">vosk-model-small-en-us-0.15</code>{' '}
              into <code className="font-mono text-xs text-sky-300">app/src/main/assets/model-en-us/</code>,
              uncomment <code className="font-mono text-xs text-sky-300">libs.vosk.android</code> in{' '}
              <code className="font-mono text-xs text-sky-300">app/build.gradle.kts</code>, and
              select Vosk in Settings.
            </p>
          </div>
        </div>
      </section>

      <section className="mb-12">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xl font-semibold text-slate-100">03. Adding new voice commands</h2>
          <button
            type="button"
            onClick={onOpenCommandMatcher}
            className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
          >
            Inspect CommandMatcher.kt
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="text-sm leading-relaxed text-slate-400">
          Every spoken phrase rule is isolated inside{' '}
          <code className="font-mono text-xs text-sky-300">commands/CommandMatcher.kt</code>. Add a
          new variant in <code className="font-mono text-xs text-sky-300">CommandModels.kt</code>,
          add a single regex or string branch in <code className="font-mono text-xs text-sky-300">matchCommand()</code>,
          and implement the intent inside <code className="font-mono text-xs text-sky-300">ActionExecutor.kt</code>.
        </p>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold text-slate-100">04. Permissions and safety summary</h2>
        <div className="overflow-x-auto rounded-xl border border-[#233044] bg-[#111722]">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#233044] text-xs font-medium text-slate-400">
                <th className="px-4 py-3">Permission</th>
                <th className="px-4 py-3">Why X Pro uses it</th>
                <th className="px-4 py-3">How it is granted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C2636]">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.permission} className="hover:bg-[#17202E]/60">
                  <td className="px-4 py-3 font-mono text-xs text-sky-300 whitespace-nowrap">
                    {row.permission}
                  </td>
                  <td className="px-4 py-3 text-slate-300">{row.purpose}</td>
                  <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{row.grant}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
