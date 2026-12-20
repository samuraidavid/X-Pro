import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Mic,
  Settings,
  ShieldCheck,
  Square,
  Trash2,
} from 'lucide-react';
import type { SimPermissions, SimState } from '../engine/sessionEngine';

export type PhoneScreen = 'setup' | 'main' | 'settings';

interface PhoneSimulatorProps {
  sim: SimState;
  permissions: SimPermissions;
  screen: PhoneScreen;
  onChangeScreen: (screen: PhoneScreen) => void;
  onToggleListening: () => void;
  onStopListening: () => void;
  onClearLogs: () => void;
  onGrantPermission: (key: keyof SimPermissions) => void;
  onGrantAllPermissions: () => void;
  onUpdateWakePhrase: (phrase: string) => void;
  onUpdateEngine: (engine: 'SpeechRecognizer' | 'Vosk') => void;
  onAddAlias: (spoken: string, target: string) => void;
  onRemoveAlias: (spoken: string) => void;
  screenshotFlash: boolean;
}

const PERMISSION_ITEMS: Array<{
  key: keyof SimPermissions;
  title: string;
  desc: string;
  buttonLabel: string;
}> = [
  {
    key: 'microphone',
    title: 'Microphone',
    desc: 'Listen offline for your wake phrase and voice commands.',
    buttonLabel: 'Allow Microphone',
  },
  {
    key: 'notifications',
    title: 'Notifications',
    desc: 'Show the listening foreground service notification with Stop.',
    buttonLabel: 'Allow Notifications',
  },
  {
    key: 'contacts',
    title: 'Contacts',
    desc: 'Look up contact names for calling and messaging.',
    buttonLabel: 'Allow Contacts',
  },
  {
    key: 'callPhone',
    title: 'Phone Calls',
    desc: 'Place calls only after you confirm aloud.',
    buttonLabel: 'Allow Phone Calls',
  },
  {
    key: 'sendSms',
    title: 'SMS Messaging',
    desc: 'Send plain text messages after read-back confirmation.',
    buttonLabel: 'Allow SMS',
  },
  {
    key: 'accessibility',
    title: 'Accessibility Service',
    desc: 'Home, Back, close app, scroll, screenshot, and chat send.',
    buttonLabel: 'Open Accessibility Settings',
  },
  {
    key: 'notificationAccess',
    title: 'Notification Access',
    desc: 'Read unread messages aloud and reply by voice.',
    buttonLabel: 'Open Notification Access',
  },
];

export function PhoneSimulator({
  sim,
  permissions,
  screen,
  onChangeScreen,
  onToggleListening,
  onStopListening,
  onClearLogs,
  onGrantPermission,
  onGrantAllPermissions,
  onUpdateWakePhrase,
  onUpdateEngine,
  onAddAlias,
  onRemoveAlias,
  screenshotFlash,
}: PhoneSimulatorProps) {
  const [wakeDraft, setWakeDraft] = useState(sim.wakePhrase);
  const [aliasSpoken, setAliasSpoken] = useState('');
  const [aliasTarget, setAliasTarget] = useState('');
  const [wakeSavedNotice, setWakeSavedNotice] = useState(false);

  const grantedCount = Object.values(permissions).filter(Boolean).length;
  const allGranted = grantedCount === PERMISSION_ITEMS.length;

  const handleSaveWake = () => {
    const cleaned = wakeDraft.trim();
    if (!cleaned) return;
    onUpdateWakePhrase(cleaned);
    setWakeSavedNotice(true);
    setTimeout(() => setWakeSavedNotice(false), 1500);
  };

  const handleAddAlias = () => {
    const s = aliasSpoken.trim().toLowerCase();
    const t = aliasTarget.trim();
    if (!s || !t) return;
    onAddAlias(s, t);
    setAliasSpoken('');
    setAliasTarget('');
  };

  return (
    <div className="mx-auto w-full max-w-[380px] rounded-[2.5rem] border-[6px] border-[#1F2A3C] bg-[#0A0E14] p-2 shadow-2xl shadow-black/50">
      <div className="relative flex h-[624px] flex-col overflow-hidden rounded-[2rem] bg-[#0A0E14]">
        {/* Screenshot flash overlay */}
        {screenshotFlash && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-40 bg-white/80 transition-opacity"
          />
        )}

        {/* Phone Status Bar */}
        <div className="flex items-center justify-between px-6 pb-2 pt-3 text-[11px] font-medium text-slate-400 tabular-nums">
          <span>9:41</span>
          <div className="h-4 w-20 rounded-full bg-[#151D2A]" aria-hidden="true" />
          <span>{sim.flashlightOn ? 'Torch · ' : ''}{sim.muted ? 'Mute' : `${sim.volume}%`}</span>
        </div>

        {/* Screen Switcher inside Phone Top Area for quick inspection */}
        <div className="flex items-center justify-center gap-1 px-4 pb-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#111722] p-1 border border-[#233044]">
            {(['setup', 'main', 'settings'] as PhoneScreen[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  if (tab === 'settings') setWakeDraft(sim.wakePhrase);
                  onChangeScreen(tab);
                }}
                className={`rounded-md px-3 py-1 text-[11px] font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  screen === tab
                    ? 'bg-[#1C283B] text-sky-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab === 'setup' ? 'Setup' : tab === 'main' ? 'Home' : 'Settings'}
              </button>
            ))}
          </div>
        </div>

        {/* SETUP SCREEN */}
        {screen === 'setup' && (
          <div className="flex flex-1 flex-col overflow-y-auto px-4 pb-5 pt-2">
            <div className="mb-4">
              <h2 className="text-xl font-bold text-slate-100">X Pro Setup</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Allow each permission one by one. X Pro runs offline with no internet access.
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-400 tabular-nums">
                <span>
                  {grantedCount} of {PERMISSION_ITEMS.length} ready
                </span>
                {!allGranted && (
                  <button
                    type="button"
                    onClick={onGrantAllPermissions}
                    className="font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    Allow all (demo)
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {PERMISSION_ITEMS.map((item, idx) => {
                const granted = permissions[item.key];
                return (
                  <div
                    key={item.key}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      granted
                        ? 'border-[#233044] bg-[#111722]'
                        : 'border-sky-400/35 bg-[#111722]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">
                        {idx + 1}. {item.title}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                          granted ? 'text-sky-400' : 'text-slate-500'
                        }`}
                      >
                        {granted && <Check className="h-3 w-3" />}
                        {granted ? 'Granted' : 'Needed'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{item.desc}</p>
                    {!granted && (
                      <button
                        type="button"
                        onClick={() => onGrantPermission(item.key)}
                        className="mt-2.5 w-full rounded-lg border border-sky-400/40 bg-sky-400/10 py-2 text-xs font-medium text-sky-300 transition-colors hover:bg-sky-400/20 cursor-pointer"
                      >
                        {item.buttonLabel}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onChangeScreen('main')}
              className="mt-4 w-full rounded-xl bg-sky-400 py-3 text-sm font-semibold text-[#061523] transition-colors hover:bg-sky-300 cursor-pointer shrink-0"
            >
              Continue to X Pro
            </button>
          </div>
        )}

        {/* MAIN SCREEN */}
        {screen === 'main' && (
          <div className="flex flex-1 flex-col overflow-hidden px-4 pb-4 pt-1">
            {/* App header */}
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-slate-100">X Pro</span>
                <span className="text-xs text-slate-500">· {sim.activeApp}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onChangeScreen('setup')}
                  aria-label="Open permissions setup"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#17202E] hover:text-slate-100 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWakeDraft(sim.wakePhrase);
                    onChangeScreen('settings');
                  }}
                  aria-label="Open X Pro settings"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#17202E] hover:text-slate-100 cursor-pointer"
                >
                  <Settings className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Center Round Button */}
            <div className="flex flex-col items-center py-3">
              <div className="relative">
                {sim.isListening && (
                  <span
                    aria-hidden="true"
                    className="animate-listening-ring pointer-events-none absolute inset-0 rounded-full border border-sky-400/50"
                  />
                )}
                <button
                  type="button"
                  onClick={onToggleListening}
                  aria-label={sim.isListening ? 'Stop listening' : 'Start listening'}
                  aria-pressed={sim.isListening}
                  className={`relative flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
                    sim.isListening
                      ? 'border-sky-400 bg-sky-400/15 text-sky-300 hover:bg-sky-400/20'
                      : 'border-[#2B3B54] bg-[#111722] text-slate-300 hover:border-sky-400/60'
                  }`}
                >
                  {sim.isListening ? (
                    <Square className="h-9 w-9 fill-sky-400 text-sky-400" />
                  ) : (
                    <Mic className="h-10 w-10 text-sky-400" />
                  )}
                  <span className="mt-2 text-xs font-semibold text-slate-100">
                    {sim.isListening ? 'Listening' : 'Start'}
                  </span>
                </button>
              </div>

              <p
                data-testid="phone-status"
                className="mt-4 max-w-[300px] text-center text-sm font-medium text-slate-100"
              >
                {sim.status}
              </p>
              <p className="mt-1 text-center text-[11px] text-slate-400">
                Wake phrase: “{sim.wakePhrase}” · {sim.engineType}
              </p>

              {/* Big Stop Button */}
              <button
                type="button"
                onClick={onStopListening}
                disabled={!sim.isListening}
                className="mt-4 w-full rounded-xl bg-red-500/90 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:bg-[#17202E] disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
              >
                Stop Listening
              </button>
            </div>

            {/* Scrolling Command Log */}
            <div className="flex items-center justify-between pb-2">
              <span className="text-xs font-semibold text-slate-300">Recent Commands</span>
              {sim.logs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div
              data-testid="command-log"
              className="flex-1 overflow-y-auto rounded-2xl border border-[#233044] bg-[#111722] px-3.5"
            >
              {sim.logs.length === 0 ? (
                <p className="py-8 text-center text-xs leading-relaxed text-slate-400">
                  No commands yet. Speak or try a sample command on the right panel.
                </p>
              ) : (
                <ul className="divide-y divide-[#1E2A3C]">
                  {sim.logs.map((entry) => (
                    <li key={entry.id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-slate-100">
                          {entry.input}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-500 tabular-nums">
                          {entry.timestamp}
                        </span>
                      </div>
                      <p
                        className={`mt-1 text-xs leading-snug ${
                          entry.category === 'error'
                            ? 'text-red-300'
                            : entry.category === 'safety'
                            ? 'text-amber-300'
                            : 'text-sky-300'
                        }`}
                      >
                        {entry.reply}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* SETTINGS SCREEN */}
        {screen === 'settings' && (
          <div className="flex flex-1 flex-col overflow-y-auto px-4 pb-5 pt-1">
            <div className="mb-4 flex items-center gap-2 py-2">
              <button
                type="button"
                onClick={() => onChangeScreen('main')}
                aria-label="Back to main screen"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-[#17202E] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h2 className="text-lg font-bold text-slate-100">Settings</h2>
            </div>

            {/* Wake phrase */}
            <div className="mb-5">
              <label htmlFor="wake-phrase-input" className="block text-xs font-semibold text-slate-200">
                Wake phrase
              </label>
              <input
                id="wake-phrase-input"
                type="text"
                value={wakeDraft}
                onChange={(e) => setWakeDraft(e.target.value)}
                className="mt-2 w-full rounded-lg border border-[#233044] bg-[#111722] px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveWake}
                className="mt-2 rounded-lg bg-sky-400 px-3.5 py-1.5 text-xs font-semibold text-[#061523] hover:bg-sky-300 cursor-pointer"
              >
                {wakeSavedNotice ? 'Saved' : 'Save Wake Phrase'}
              </button>
            </div>

            {/* Offline engine */}
            <div className="mb-5">
              <span className="block text-xs font-semibold text-slate-200">Offline Speech Engine</span>
              <div className="mt-2 space-y-2">
                {(
                  [
                    {
                      id: 'SpeechRecognizer',
                      title: 'Android SpeechRecognizer',
                      desc: 'Uses downloaded on-device language pack',
                    },
                    {
                      id: 'Vosk',
                      title: 'Vosk Offline Model',
                      desc: 'Fallback if system recognizer stops listening',
                    },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onUpdateEngine(option.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      sim.engineType === option.id
                        ? 'border-sky-400 bg-sky-400/10'
                        : 'border-[#233044] bg-[#111722] hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-100">{option.title}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{option.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom App Aliases */}
            <div>
              <span className="block text-xs font-semibold text-slate-200">Custom App Aliases</span>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Example: saying “open music” launches Spotify.
              </p>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={aliasSpoken}
                  onChange={(e) => setAliasSpoken(e.target.value)}
                  placeholder="Spoken word"
                  aria-label="Alias spoken word"
                  className="rounded-lg border border-[#233044] bg-[#111722] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <input
                  type="text"
                  value={aliasTarget}
                  onChange={(e) => setAliasTarget(e.target.value)}
                  placeholder="App name"
                  aria-label="Alias target app name"
                  className="rounded-lg border border-[#233044] bg-[#111722] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleAddAlias}
                className="mt-2 rounded-lg border border-sky-400/40 bg-sky-400/10 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-400/20 cursor-pointer"
              >
                Add Alias
              </button>

              <ul className="mt-3 space-y-1.5">
                {Object.entries(sim.customAliases).map(([spoken, target]) => (
                  <li
                    key={spoken}
                    className="flex items-center justify-between rounded-lg border border-[#233044] bg-[#111722] px-3 py-2 text-xs"
                  >
                    <span className="text-slate-200">
                      “{spoken}” → {target}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveAlias(spoken)}
                      aria-label={`Remove alias ${spoken}`}
                      className="text-slate-500 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
                {Object.keys(sim.customAliases).length === 0 && (
                  <li className="py-2 text-xs text-slate-500">No custom aliases added.</li>
                )}
              </ul>
            </div>
          </div>
        )}

        {/* Home indicator bar */}
        <div className="flex items-center justify-center pb-2.5 pt-1">
          <div className="h-1 w-28 rounded-full bg-slate-700" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
