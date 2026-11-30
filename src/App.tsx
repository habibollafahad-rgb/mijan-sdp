import { useCallback, useEffect, useState } from 'react';
import { Settings, X } from 'lucide-react';
import { ChatStudio } from './components/ChatStudio';
import { HologramCore } from './components/HologramCore';
import { MemoryRail } from './components/MemoryRail';
import { SettingsModal } from './components/SettingsModal';
import { StudentProfileCard } from './components/StudentProfileCard';
import { StudyPlanPanel } from './components/StudyPlanPanel';
import { TodayGoalsCard } from './components/TodayGoalsCard';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  PERSONAS,
  STARTER_DAILY_GOALS,
  STARTER_MEMORIES,
  type AppTab,
  type ChatMessage,
  type DailyGoal,
  type MemoryCategory,
  type MemoryItem,
  type MemoryMutation,
  type PersonaId,
  type StudentProfile,
  type StudyMood,
  type StudyPlan,
  type UserSettings,
} from './types/assistant';

const MEMORY_STORAGE_KEY = 'mizan_memory_v1';
const SETTINGS_STORAGE_KEY = 'mizan_settings_v1';
const PERSONA_STORAGE_KEY = 'mizan_persona_v1';
const CHAT_STORAGE_KEY = 'mizan_chat_v1';
const PROFILE_STORAGE_KEY = 'mizan_profile_v1';
const DAILY_GOALS_STORAGE_KEY = 'mizan_daily_goals_v1';
const STUDY_PLANS_STORAGE_KEY = 'mizan_study_plans_v1';
const MOOD_STORAGE_KEY = 'mizan_study_mood_v1';

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [mobilePanel, setMobilePanel] = useState<'core' | 'chat' | 'memory'>('core');

  const [profile, setProfile] = useState<StudentProfile>(() => ({
    ...DEFAULT_PROFILE,
    ...loadStoredJson<Partial<StudentProfile>>(PROFILE_STORAGE_KEY, {}),
  }));
  const [dailyGoals, setDailyGoals] = useState<DailyGoal[]>(() =>
    loadStoredJson<DailyGoal[]>(DAILY_GOALS_STORAGE_KEY, STARTER_DAILY_GOALS)
  );
  const [studyMood, setStudyMood] = useState<StudyMood | null>(() => {
    const saved = localStorage.getItem(MOOD_STORAGE_KEY) as StudyMood | null;
    return saved || 'focused';
  });
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>(() =>
    loadStoredJson<StudyPlan[]>(STUDY_PLANS_STORAGE_KEY, [])
  );
  const [activePlanId, setActivePlanId] = useState<string | null>(() => {
    const saved = loadStoredJson<StudyPlan[]>(STUDY_PLANS_STORAGE_KEY, []);
    return saved[0]?.id ?? null;
  });

  const [memories, setMemories] = useState<MemoryItem[]>(() =>
    loadStoredJson<MemoryItem[]>(MEMORY_STORAGE_KEY, STARTER_MEMORIES)
  );
  const [settings, setSettings] = useState<UserSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadStoredJson<Partial<UserSettings>>(SETTINGS_STORAGE_KEY, {}),
  }));
  const [persona, setPersona] = useState<PersonaId>(() => {
    const saved = localStorage.getItem(PERSONA_STORAGE_KEY) as PersonaId | null;
    return saved && PERSONAS[saved] ? saved : 'companion';
  });
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadStoredJson<ChatMessage[]>(CHAT_STORAGE_KEY, [])
  );

  const [isSending, setIsSending] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [serverCapabilities, setServerCapabilities] = useState({
    hasServerGeminiKey: true,
    hasServerElevenLabsKey: false,
  });

  useEffect(() => {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    localStorage.setItem(DAILY_GOALS_STORAGE_KEY, JSON.stringify(dailyGoals));
  }, [dailyGoals]);

  useEffect(() => {
    if (studyMood) {
      localStorage.setItem(MOOD_STORAGE_KEY, studyMood);
    }
  }, [studyMood]);

  useEffect(() => {
    localStorage.setItem(STUDY_PLANS_STORAGE_KEY, JSON.stringify(studyPlans));
  }, [studyPlans]);

  useEffect(() => {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(memories));
  }, [memories]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(PERSONA_STORAGE_KEY, persona);
  }, [persona]);

  useEffect(() => {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-50)));
  }, [messages]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { hasServerGeminiKey?: boolean; hasServerElevenLabsKey?: boolean } | null) => {
        if (data) {
          setServerCapabilities({
            hasServerGeminiKey: Boolean(data.hasServerGeminiKey),
            hasServerElevenLabsKey: Boolean(data.hasServerElevenLabsKey),
          });
        }
      })
      .catch(() => {
        // ignore health probe failure
      });
  }, []);

  const handleVoiceError = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  const activePlan = studyPlans.find((p) => p.id === activePlanId) || studyPlans[0] || null;

  const sendMessageRef = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}-u`,
        role: 'user',
        text: trimmed,
        persona,
        timestamp: new Date().toISOString(),
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setIsSending(true);
      setNotice(null);

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (settings.geminiApiKey.trim()) {
          headers['x-gemini-key'] = settings.geminiApiKey.trim();
        }

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
            persona,
            memories,
            speechLang: settings.speechLang,
            profile,
            dailyGoals,
            studyPlan: activePlan,
            studyMood,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          memoryMutations?: MemoryMutation[];
          updatedMemories?: MemoryItem[];
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || 'Assistant request failed.');
        }

        if (Array.isArray(data.updatedMemories)) {
          setMemories(data.updatedMemories);
        }

        const replyText = data.reply || 'Done.';
        const assistantMsg: ChatMessage = {
          id: `msg-${Date.now()}-a`,
          role: 'assistant',
          text: replyText,
          persona,
          timestamp: new Date().toISOString(),
          memoryMutations: data.memoryMutations,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        setIsSending(false);

        if (settings.autoSpeak) {
          void voice.speakText(replyText, assistantMsg.id);
        } else {
          voice.setVoiceState('idle');
        }
      } catch (err) {
        setIsSending(false);
        voice.setVoiceState('idle');
        const errMsg = err instanceof Error ? err.message : 'Unable to reach assistant.';
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-err`,
            role: 'assistant',
            text: errMsg,
            persona,
            timestamp: new Date().toISOString(),
            error: true,
          },
        ]);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      activePlan,
      dailyGoals,
      memories,
      messages,
      persona,
      profile,
      settings.autoSpeak,
      settings.geminiApiKey,
      settings.speechLang,
      studyMood,
    ]
  );

  const voice = useVoiceEngine({
    settings,
    persona,
    onTranscriptReady: (transcript) => {
      void sendMessageRef(transcript);
    },
    onVoiceError: handleVoiceError,
  });

  useEffect(() => {
    if (isSending && voice.voiceState !== 'listening') {
      voice.setVoiceState('thinking');
    }
  }, [isSending, voice]);

  const handleToggleDailyGoal = (id: string) => {
    setDailyGoals((prev) =>
      prev.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g))
    );
  };

  const handleUpdateDailyGoal = (id: string, text: string) => {
    setDailyGoals((prev) => prev.map((g) => (g.id === id ? { ...g, text } : g)));
  };

  const handleSendToDailyGoal = (text: string) => {
    setDailyGoals((prev) => {
      const next = [...prev];
      const firstIncompleteIdx = next.findIndex((g) => !g.completed);
      const replaceIdx = firstIncompleteIdx >= 0 ? firstIncompleteIdx : 0;
      next[replaceIdx] = { id: next[replaceIdx].id, text, completed: false };
      return next;
    });
    setActiveTab('dashboard');
    setNotice("Pinned study task to Today's 3 Study Goals.");
  };

  const handleAddMemory = (category: MemoryCategory, content: string) => {
    const now = new Date().toISOString();
    const newItem: MemoryItem = {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      category,
      content,
      completed: category === 'goal' ? false : undefined,
      createdAt: now,
      updatedAt: now,
      source: 'user',
    };
    setMemories((prev) => [newItem, ...prev]);
  };

  const handleToggleMemoryGoal = (id: string) => {
    setMemories((prev) =>
      prev.map((m) =>
        m.id === id
          ? { ...m, completed: !m.completed, updatedAt: new Date().toISOString() }
          : m
      )
    );
  };

  const handleUpdateMemory = (id: string, content: string) => {
    setMemories((prev) =>
      prev.map((m) =>
        m.id === id ? { ...m, content, updatedAt: new Date().toISOString() } : m
      )
    );
  };

  const handleDeleteMemory = (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleImportMemories = (imported: MemoryItem[]) => {
    setMemories((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const merged = [...prev];
      for (const item of imported) {
        if (!existingIds.has(item.id)) {
          merged.push(item);
        }
      }
      return merged;
    });
  };

  const handleToggleMic = () => {
    if (voice.voiceState === 'listening') {
      voice.stopListening();
    } else {
      void voice.startListening();
    }
  };

  return (
    <div className="h-screen w-full flex flex-col bg-[#070B12] text-slate-100 overflow-hidden">
      {/* Top Bar Contract: 3 single-line zones separated by gap-8 */}
      <header className="h-14 shrink-0 px-5 border-b border-slate-800/80 bg-[#090E17] flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <div className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          মিজান
        </div>

        {/* Zone 2: Clean Workspace Navigation Links */}
        <nav
          aria-label="Primary workspace navigation"
          className="flex items-center gap-6 text-xs sm:text-sm font-medium shrink-0"
        >
          {(
            [
              { id: 'dashboard', label: 'Companion' },
              { id: 'study-plan', label: 'Study Plan' },
              { id: 'memory', label: 'Memory & Profile' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'text-cyan-300 border-cyan-400'
                    : 'text-slate-400 border-transparent hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action (API Settings) */}
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#0D1420] border border-slate-700/80 text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0"
        >
          <Settings className="w-3.5 h-3.5 text-cyan-400" />
          <span>API Settings</span>
        </button>
      </header>

      {/* Mobile Sub-panel Switcher when on Dashboard */}
      {activeTab === 'dashboard' && (
        <div className="lg:hidden shrink-0 px-4 py-2 border-b border-slate-800/80 bg-[#0A101A] flex items-center justify-center">
          <div className="flex items-center gap-1 bg-[#070B12] p-1 rounded-lg border border-slate-800">
            {(
              [
                { id: 'core', label: 'Voice Core' },
                { id: 'chat', label: 'Chat' },
                { id: 'memory', label: 'Goals & Memory' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobilePanel(tab.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                  mobilePanel === tab.id
                    ? 'bg-[#12263A] text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Inline Notice Banner */}
      {notice && (
        <div className="shrink-0 px-5 py-2 bg-[#0E2439] border-b border-cyan-500/30 flex items-center justify-between gap-4 text-xs text-cyan-100">
          <span>{notice}</span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setSettingsOpen(true);
              }}
              className="font-medium text-cyan-300 hover:underline whitespace-nowrap"
            >
              API Settings
            </button>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notice"
              className="text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Workspace Body */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'dashboard' && (
          <div className="h-full grid grid-cols-1 lg:grid-cols-[295px_1fr_410px] xl:grid-cols-[315px_1fr_450px]">
            {/* Left Column: Mood + Today's 3 Study Goals + Lightweight Memory */}
            <div
              className={`${
                mobilePanel === 'memory' ? 'flex' : 'hidden'
              } lg:flex flex-col min-h-0 h-full border-r border-slate-800/80 bg-[#0D1420] overflow-hidden`}
            >
              <TodayGoalsCard
                goals={dailyGoals}
                mood={studyMood}
                onToggleGoal={handleToggleDailyGoal}
                onUpdateGoal={handleUpdateDailyGoal}
                onSelectMood={setStudyMood}
              />
              <div className="flex-1 min-h-0">
                <MemoryRail
                  memories={memories}
                  onAddMemory={handleAddMemory}
                  onToggleGoal={handleToggleMemoryGoal}
                  onUpdateMemory={handleUpdateMemory}
                  onDeleteMemory={handleDeleteMemory}
                  onImportMemories={handleImportMemories}
                />
              </div>
            </div>

            {/* Center Stage: Voice Core & Style Switcher */}
            <div
              className={`${
                mobilePanel === 'core' ? 'block' : 'hidden'
              } lg:block min-h-0 h-full`}
            >
              <HologramCore
                persona={persona}
                studentName={profile.name}
                voiceState={voice.voiceState}
                interimTranscript={voice.interimTranscript}
                audioLevelRef={voice.audioLevelRef}
                frequencyBinsRef={voice.frequencyBinsRef}
                onSelectPersona={setPersona}
                onToggleMic={handleToggleMic}
                onStopSpeaking={voice.stopSpeaking}
              />
            </div>

            {/* Right Column: Live Transcript & Study Chat */}
            <div
              className={`${
                mobilePanel === 'chat' ? 'block' : 'hidden'
              } lg:block min-h-0 h-full`}
            >
              <ChatStudio
                messages={messages}
                persona={persona}
                voiceState={voice.voiceState}
                autoSpeak={settings.autoSpeak}
                speakingMessageId={voice.speakingMessageId}
                isSending={isSending}
                onSendMessage={(txt) => void sendMessageRef(txt)}
                onToggleMic={handleToggleMic}
                onToggleAutoSpeak={() =>
                  setSettings((prev) => ({ ...prev, autoSpeak: !prev.autoSpeak }))
                }
                onSpeakMessage={(txt, id) => void voice.speakText(txt, id)}
                onStopSpeaking={voice.stopSpeaking}
                onClearChat={() => setMessages([])}
              />
            </div>
          </div>
        )}

        {activeTab === 'study-plan' && (
          <StudyPlanPanel
            plans={studyPlans}
            activePlanId={activePlan?.id ?? null}
            profile={profile}
            speechLang={settings.speechLang}
            geminiApiKey={settings.geminiApiKey}
            onPlanGenerated={(plan) => {
              setStudyPlans((prev) => [plan, ...prev]);
              setActivePlanId(plan.id);
            }}
            onSelectPlan={(id) => setActivePlanId(id)}
            onToggleTask={(planId, taskId) => {
              setStudyPlans((prev) =>
                prev.map((p) =>
                  p.id === planId
                    ? {
                        ...p,
                        tasks: p.tasks.map((t) =>
                          t.id === taskId ? { ...t, completed: !t.completed } : t
                        ),
                      }
                    : p
                )
              );
            }}
            onDeletePlan={(planId) => {
              setStudyPlans((prev) => prev.filter((p) => p.id !== planId));
              if (activePlanId === planId) setActivePlanId(null);
            }}
            onSendToDailyGoal={handleSendToDailyGoal}
          />
        )}

        {activeTab === 'memory' && (
          <div className="h-full overflow-y-auto obsidian-scroll bg-[#070B12] px-6 py-6">
            <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start">
              <StudentProfileCard profile={profile} onChange={setProfile} />
              <div className="rounded-2xl border border-slate-800/80 bg-[#0D1420] overflow-hidden h-[560px]">
                <MemoryRail
                  memories={memories}
                  onAddMemory={handleAddMemory}
                  onToggleGoal={handleToggleMemoryGoal}
                  onUpdateMemory={handleUpdateMemory}
                  onDeleteMemory={handleDeleteMemory}
                  onImportMemories={handleImportMemories}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* API Settings (BYOK) Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        hasServerGeminiKey={serverCapabilities.hasServerGeminiKey}
        hasServerElevenLabsKey={serverCapabilities.hasServerElevenLabsKey}
        onClose={() => setSettingsOpen(false)}
        onSave={(next) => {
          setSettings(next);
          setNotice(null);
        }}
      />
    </div>
  );
}
