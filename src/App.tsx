import { useEffect, useState } from 'react';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { SimulatorWorkbench } from './components/SimulatorWorkbench';
import { CodeExplorer } from './components/CodeExplorer';
import { BuildGuide } from './components/BuildGuide';
import type { PhoneScreen } from './components/PhoneSimulator';
import {
  createInitialSimState,
  processTranscript,
  type SimPermissions,
  type SimState,
} from './engine/sessionEngine';
import { downloadAndroidProjectZip } from './utils/exportZip';

const STORAGE_KEY = 'xpro_simulator_prefs_v1';
const COMMAND_MATCHER_PATH = 'app/src/main/java/com/xpro/voice/commands/CommandMatcher.kt';

interface PersistedPrefs {
  wakePhrase: string;
  customAliases: Record<string, string>;
  engineType: 'SpeechRecognizer' | 'Vosk';
  setupCompleted: boolean;
}

function loadPrefs(): Partial<PersistedPrefs> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<PersistedPrefs>) : {};
  } catch {
    return {};
  }
}

export default function App() {
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [prefs] = useState<Partial<PersistedPrefs>>(() => loadPrefs());

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('simulator');
  const [selectedCodePath, setSelectedCodePath] = useState<string>(COMMAND_MATCHER_PATH);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const [sim, setSim] = useState<SimState>(() => {
    const base = createInitialSimState();
    const wakePhrase = prefs.wakePhrase || base.wakePhrase;
    return {
      ...base,
      wakePhrase,
      status: `Waiting for "${wakePhrase}"`,
      customAliases: prefs.customAliases || base.customAliases,
      engineType: prefs.engineType || base.engineType,
    };
  });

  const [permissions, setPermissions] = useState<SimPermissions>(() => {
    const ready = Boolean(prefs.setupCompleted || autostart);
    return {
      microphone: ready,
      notifications: ready,
      contacts: ready,
      callPhone: ready,
      sendSms: ready,
      accessibility: ready,
      notificationAccess: ready,
    };
  });

  const [phoneScreen, setPhoneScreen] = useState<PhoneScreen>(() =>
    autostart || prefs.setupCompleted ? 'main' : 'setup'
  );
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [screenshotFlash, setScreenshotFlash] = useState(false);

  useEffect(() => {
    try {
      const next: PersistedPrefs = {
        wakePhrase: sim.wakePhrase,
        customAliases: sim.customAliases,
        engineType: sim.engineType,
        setupCompleted: phoneScreen !== 'setup' || Object.values(permissions).every(Boolean),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, [sim.wakePhrase, sim.customAliases, sim.engineType, phoneScreen, permissions]);

  const speakBrowserReply = (reply: string) => {
    if (!ttsEnabled || !reply || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(reply);
      utterance.rate = 1.03;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis errors in restricted environments
    }
  };

  const handleSubmitCommand = (text: string) => {
    setPhoneScreen('main');
    setSim((prev) => {
      const result = processTranscript(prev, text);
      if (result.state.screenshotCount > prev.screenshotCount) {
        setScreenshotFlash(true);
        setTimeout(() => setScreenshotFlash(false), 180);
      }
      speakBrowserReply(result.spokenReply);
      return result.state;
    });
  };

  const handleToggleListening = () => {
    setSim((prev) => {
      const nextListening = !prev.isListening;
      return {
        ...prev,
        isListening: nextListening,
        dialogState: { kind: 'WAITING_WAKE' },
        status: nextListening ? `Waiting for "${prev.wakePhrase}"` : 'Stopped',
      };
    });
  };

  const handleStopListening = () => {
    setSim((prev) => ({
      ...prev,
      isListening: false,
      dialogState: { kind: 'WAITING_WAKE' },
      status: 'Stopped',
    }));
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      await downloadAndroidProjectZip();
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleOpenCommandMatcher = () => {
    setSelectedCodePath(COMMAND_MATCHER_PATH);
    setActiveTab('code');
  };

  return (
    <div className="min-h-screen bg-[#0A0E14] text-slate-100">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onDownloadZip={handleDownloadZip}
        downloading={downloadingZip}
      />

      {activeTab === 'simulator' && (
        <SimulatorWorkbench
          sim={sim}
          permissions={permissions}
          phoneScreen={phoneScreen}
          onChangePhoneScreen={setPhoneScreen}
          onSubmitCommand={handleSubmitCommand}
          onToggleListening={handleToggleListening}
          onStopListening={handleStopListening}
          onClearLogs={() => setSim((prev) => ({ ...prev, logs: [] }))}
          onGrantPermission={(key) =>
            setPermissions((prev) => ({ ...prev, [key]: true }))
          }
          onGrantAllPermissions={() =>
            setPermissions({
              microphone: true,
              notifications: true,
              contacts: true,
              callPhone: true,
              sendSms: true,
              accessibility: true,
              notificationAccess: true,
            })
          }
          onUpdateWakePhrase={(phrase) =>
            setSim((prev) => ({
              ...prev,
              wakePhrase: phrase,
              status: prev.isListening ? `Waiting for "${phrase}"` : prev.status,
            }))
          }
          onUpdateEngine={(engineType) =>
            setSim((prev) => ({ ...prev, engineType }))
          }
          onAddAlias={(spoken, target) =>
            setSim((prev) => ({
              ...prev,
              customAliases: { ...prev.customAliases, [spoken]: target },
            }))
          }
          onRemoveAlias={(spoken) =>
            setSim((prev) => {
              const next = { ...prev.customAliases };
              delete next[spoken];
              return { ...prev, customAliases: next };
            })
          }
          ttsEnabled={ttsEnabled}
          onToggleTts={() => setTtsEnabled((v) => !v)}
          screenshotFlash={screenshotFlash}
          onOpenCommandMatcher={handleOpenCommandMatcher}
        />
      )}

      {activeTab === 'code' && (
        <CodeExplorer
          selectedPath={selectedCodePath}
          onSelectPath={setSelectedCodePath}
          onDownloadZip={handleDownloadZip}
        />
      )}

      {activeTab === 'guide' && (
        <BuildGuide
          onDownloadZip={handleDownloadZip}
          onOpenCommandMatcher={handleOpenCommandMatcher}
        />
      )}
    </div>
  );
}
