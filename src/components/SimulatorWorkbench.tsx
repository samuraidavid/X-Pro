import { useState, type FormEvent } from 'react';
import { ArrowRight, Mic, MicOff, Send, Volume2, VolumeX } from 'lucide-react';
import { PhoneSimulator, type PhoneScreen } from './PhoneSimulator';
import type { SimPermissions, SimState } from '../engine/sessionEngine';

interface SimulatorWorkbenchProps {
  sim: SimState;
  permissions: SimPermissions;
  phoneScreen: PhoneScreen;
  onChangePhoneScreen: (screen: PhoneScreen) => void;
  onSubmitCommand: (text: string) => void;
  onToggleListening: () => void;
  onStopListening: () => void;
  onClearLogs: () => void;
  onGrantPermission: (key: keyof SimPermissions) => void;
  onGrantAllPermissions: () => void;
  onUpdateWakePhrase: (phrase: string) => void;
  onUpdateEngine: (engine: 'SpeechRecognizer' | 'Vosk') => void;
  onAddAlias: (spoken: string, target: string) => void;
  onRemoveAlias: (spoken: string) => void;
  ttsEnabled: boolean;
  onToggleTts: () => void;
  screenshotFlash: boolean;
  onOpenCommandMatcher: () => void;
}

const COMMAND_GROUPS = [
  {
    title: 'Apps & Navigation',
    commands: [
      'Hey X Pro, open Spotify',
      'open music',
      'go home',
      'close app',
      'go back',
      'scroll down',
    ],
  },
  {
    title: 'Media & Volume',
    commands: [
      'play Shape of You on Spotify',
      'search YouTube for lo-fi music',
      'pause',
      'next',
      'volume up',
      'mute',
    ],
  },
  {
    title: 'Device Actions',
    commands: [
      'take screenshot',
      'turn on flashlight',
      'turn off flashlight',
      'what time is it',
      'X Pro stop',
    ],
  },
  {
    title: 'Calling & Messaging',
    commands: [
      'call Rahim',
      'send a WhatsApp message to Tony',
      'send a message to Alex',
      'read my messages',
      'reply to Tony',
      'cancel',
    ],
  },
];

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function SimulatorWorkbench({
  sim,
  permissions,
  phoneScreen,
  onChangePhoneScreen,
  onSubmitCommand,
  onToggleListening,
  onStopListening,
  onClearLogs,
  onGrantPermission,
  onGrantAllPermissions,
  onUpdateWakePhrase,
  onUpdateEngine,
  onAddAlias,
  onRemoveAlias,
  ttsEnabled,
  onToggleTts,
  screenshotFlash,
  onOpenCommandMatcher,
}: SimulatorWorkbenchProps) {
  const [commandInput, setCommandInput] = useState('');
  const [micActive, setMicActive] = useState(false);
  const [micNote, setMicNote] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    onSubmitCommand(commandInput.trim());
    setCommandInput('');
  };

  const handleSpeakClick = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setMicNote('Browser speech input is unavailable here. Type or tap a command below.');
      return;
    }

    try {
      const rec = new Rec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setMicActive(true);
      setMicNote('Listening to your microphone…');
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          onSubmitCommand(transcript);
          setMicNote(`Heard: “${transcript}”`);
        }
      };
      rec.onerror = () => {
        setMicActive(false);
        setMicNote('Microphone denied or unavailable. Type a command instead.');
      };
      rec.onend = () => setMicActive(false);
      rec.start();
    } catch {
      setMicActive(false);
      setMicNote('Could not start browser microphone.');
    }
  };

  const getPromptHint = () => {
    switch (sim.dialogState.kind) {
      case 'AWAITING_CALL_CONFIRM':
        return {
          text: `Waiting for call confirmation to ${sim.dialogState.contact.name}.`,
          actions: ['yes', 'cancel'],
        };
      case 'AWAITING_CONTACT_CHOICE':
        return {
          text: 'Multiple matching contacts found. Pick which one.',
          actions: [...sim.dialogState.candidates.map((c) => c.name), 'cancel'],
        };
      case 'AWAITING_MESSAGE_BODY':
        return {
          text: `Dictate the ${sim.dialogState.pending.app} message for ${sim.dialogState.pending.contact.name}.`,
          actions: ['Hi, Tony', 'On my way in 10 minutes', 'cancel'],
        };
      case 'AWAITING_MESSAGE_CONFIRM':
        return {
          text: `Read-back confirmation for ${sim.dialogState.pending.contact.name} (${sim.dialogState.pending.app}): “${sim.dialogState.pending.body}”`,
          actions: ['send', 'cancel'],
        };
      default:
        return null;
    }
  };

  const promptHint = getPromptHint();

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
      <div className="mb-5 flex flex-col gap-3 border-b border-[#233044] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-balance text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Offline Android Voice Controller
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-400">
            Try every fixed X Pro command and safety confirmation in the simulator, or download the
            complete Kotlin and Jetpack Compose Android Studio project.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCommandMatcher}
          className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-sky-400 transition-colors hover:text-sky-300 cursor-pointer whitespace-nowrap shrink-0"
        >
          View CommandMatcher.kt
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[390px_minmax(0,1fr)] items-start">
        {/* Left: Phone Preview */}
        <section aria-label="X Pro Android phone simulator">
          <PhoneSimulator
            sim={sim}
            permissions={permissions}
            screen={phoneScreen}
            onChangeScreen={onChangePhoneScreen}
            onToggleListening={onToggleListening}
            onStopListening={onStopListening}
            onClearLogs={onClearLogs}
            onGrantPermission={onGrantPermission}
            onGrantAllPermissions={onGrantAllPermissions}
            onUpdateWakePhrase={onUpdateWakePhrase}
            onUpdateEngine={onUpdateEngine}
            onAddAlias={onAddAlias}
            onRemoveAlias={onRemoveAlias}
            screenshotFlash={screenshotFlash}
          />
        </section>

        {/* Right: Interactive Command Workbench */}
        <section aria-label="Voice command console" className="space-y-5 min-w-0">
          {/* Speak or Type Input */}
          <div className="rounded-2xl border border-[#233044] bg-[#111722] p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="voice-command-input" className="text-sm font-semibold text-slate-100">
                Speak or type a voice command
              </label>
              <button
                type="button"
                onClick={onToggleTts}
                aria-pressed={ttsEnabled}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-[#17202E] hover:text-sky-400 cursor-pointer"
              >
                {ttsEnabled ? (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                    Voice reply on
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-slate-500" />
                    Voice reply muted
                  </>
                )}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="voice-command-input"
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder={`Try: "${sim.wakePhrase}, open Spotify"`}
                className="flex-1 rounded-xl border border-[#233044] bg-[#0A0E14] px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSpeakClick}
                  aria-label="Speak command with microphone"
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer shrink-0 ${
                    micActive
                      ? 'border-sky-400 bg-sky-400/20 text-sky-300'
                      : 'border-[#233044] bg-[#17202E] text-slate-200 hover:border-sky-400/60 hover:text-sky-300'
                  }`}
                >
                  {micActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  <span className="sm:hidden">Speak</span>
                </button>
                <button
                  type="submit"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-semibold text-[#061523] transition-colors hover:bg-sky-300 cursor-pointer whitespace-nowrap shrink-0 sm:flex-none"
                >
                  <Send className="h-4 w-4" />
                  Run
                </button>
              </div>
            </form>

            {micNote && <p className="mt-2 text-xs text-slate-400">{micNote}</p>}

            {/* Active Multi-Turn Safety Prompt */}
            {promptHint && (
              <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-500/10 p-4">
                <p className="text-xs font-medium text-amber-200">{promptHint.text}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {promptHint.actions.map((actionText) => (
                    <button
                      key={actionText}
                      type="button"
                      onClick={() => onSubmitCommand(actionText)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        actionText === 'cancel'
                          ? 'border border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                          : 'bg-sky-400 text-[#061523] hover:bg-sky-300'
                      }`}
                    >
                      Say “{actionText}”
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Live Simulated Device State */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-y border-[#233044] py-4 sm:grid-cols-4">
            <div>
              <div className="text-xs text-slate-500">Active app</div>
              <div data-testid="state-active-app" className="mt-1 text-sm font-semibold text-slate-100">
                {sim.activeApp}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Media &amp; volume</div>
              <div className="mt-1 text-sm font-semibold text-slate-100 tabular-nums">
                {sim.mediaState === 'playing' ? 'Playing' : 'Paused'} ·{' '}
                {sim.muted ? 'Muted' : `${sim.volume}%`}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Flashlight</div>
              <div className="mt-1 text-sm font-semibold text-slate-100">
                {sim.flashlightOn ? 'On' : 'Off'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Screenshots</div>
              <div className="mt-1 text-sm font-semibold text-slate-100 tabular-nums">
                {sim.screenshotCount} saved
              </div>
            </div>
          </div>

          {/* Quick Command Palette */}
          <div>
            <h2 className="mb-3 text-sm font-semibold text-slate-100">
              Tap any fixed command to run it
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {COMMAND_GROUPS.map((group) => (
                <div key={group.title}>
                  <h3 className="mb-2 text-xs font-medium text-slate-500">{group.title}</h3>
                  <div className="flex flex-wrap gap-2">
                    {group.commands.map((cmd) => (
                      <button
                        key={cmd}
                        type="button"
                        onClick={() => onSubmitCommand(cmd)}
                        className="rounded-lg border border-[#233044] bg-[#111722] px-3 py-1.5 text-left text-xs text-slate-200 transition-colors hover:border-sky-400/60 hover:text-sky-300 cursor-pointer"
                      >
                        {cmd}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Unread Inbox & Confirmed Outbox */}
          <div className="grid gap-6 border-t border-[#233044] pt-4 sm:grid-cols-2">
            <div>
              <h2 className="mb-2 text-xs font-semibold text-slate-400">
                Unread notifications ({sim.unreadMessages.length})
              </h2>
              {sim.unreadMessages.length === 0 ? (
                <p className="text-xs text-slate-500">All caught up. No unread messages.</p>
              ) : (
                <ul className="divide-y divide-[#1E2A3C]">
                  {sim.unreadMessages.map((msg) => (
                    <li key={msg.id} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between text-slate-200">
                        <span className="font-medium">
                          {msg.sender} · {msg.app}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {msg.time}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-400">{msg.text}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h2 className="mb-2 text-xs font-semibold text-slate-400">
                Confirmed sent messages ({sim.sentMessages.length})
              </h2>
              {sim.sentMessages.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Messages only appear here after read-back and spoken confirmation.
                </p>
              ) : (
                <ul className="divide-y divide-[#1E2A3C]">
                  {sim.sentMessages.map((msg) => (
                    <li key={msg.id} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between text-slate-200">
                        <span className="font-medium">
                          To {msg.recipient} · {msg.app}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {msg.time}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sky-300">{msg.text}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
