import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, RefreshCw, Trash2, Volume2, X } from 'lucide-react';
import {
  DEFAULT_ELEVENLABS_VOICE_ID,
  type ElevenLabsVoice,
  type UserSettings,
} from '../types/assistant';

interface SettingsModalProps {
  isOpen: boolean;
  settings: UserSettings;
  hasServerGeminiKey: boolean;
  hasServerElevenLabsKey: boolean;
  onClose: () => void;
  onSave: (next: UserSettings) => void;
}

const FALLBACK_VOICES: ElevenLabsVoice[] = [
  { voice_id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel (Default Multilingual)' },
  { voice_id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah (Soft Conversational)' },
  { voice_id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam (Deep Clear)' },
  { voice_id: 'TxGEqnHWrfWFTfGW9XjX', name: 'Josh (Warm Natural)' },
];

export function SettingsModal({
  isOpen,
  settings,
  hasServerGeminiKey,
  hasServerElevenLabsKey,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showElevenKey, setShowElevenKey] = useState(false);
  const [voices, setVoices] = useState<ElevenLabsVoice[]>(FALLBACK_VOICES);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);
  const [voiceLoadMsg, setVoiceLoadMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDraft(settings);
      setVoiceLoadMsg('');
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const handleLoadVoices = async () => {
    setLoadingVoices(true);
    setVoiceLoadMsg('');
    try {
      const headers: Record<string, string> = {};
      if (draft.elevenLabsApiKey.trim()) {
        headers['x-elevenlabs-key'] = draft.elevenLabsApiKey.trim();
      }
      const res = await fetch('/api/voices', { headers });
      const data = (await res.json()) as { voices?: ElevenLabsVoice[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not load ElevenLabs voices.');
      }
      if (data.voices && data.voices.length > 0) {
        setVoices(data.voices);
        setVoiceLoadMsg(`Loaded ${data.voices.length} voices from ElevenLabs.`);
      } else {
        setVoiceLoadMsg('No custom voices returned; using defaults.');
      }
    } catch (err) {
      setVoiceLoadMsg(err instanceof Error ? err.message : 'Failed to load voices.');
    } finally {
      setLoadingVoices(false);
    }
  };

  const handleTestVoice = async () => {
    setTestingVoice(true);
    setVoiceLoadMsg('');
    const sampleText = 'হ্যালো মিজান, আমি আপনার পার্সোনাল এআই অ্যাসিস্ট্যান্ট।';
    const rate = Math.min(1.4, Math.max(0.7, draft.speechRate ?? 1.0));
    const pitch = Math.min(1.3, Math.max(0.7, draft.voicePitch ?? 1.0));

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (draft.elevenLabsApiKey.trim()) {
        headers['x-elevenlabs-key'] = draft.elevenLabsApiKey.trim();
      }
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: sampleText,
          voiceId: draft.elevenLabsVoiceId.trim() || DEFAULT_ELEVENLABS_VOICE_ID,
        }),
      });

      if (res.status === 400 && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(sampleText);
        utterance.lang = 'bn-BD';
        utterance.rate = rate;
        utterance.pitch = pitch;
        window.speechSynthesis.speak(utterance);
        setVoiceLoadMsg('Playing preview with browser voice.');
        return;
      }

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || 'Voice test failed.');
      }

      const arrayBuffer = await res.arrayBuffer();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      const source = ctx.createBufferSource();
      source.buffer = decoded;
      source.playbackRate.value = rate;
      source.detune.value = Math.round((pitch - 1.0) * 1200);
      source.connect(ctx.destination);
      source.onended = () => {
        void ctx.close();
      };
      source.start(0);
      setVoiceLoadMsg('Voice playback verified successfully.');
    } catch (err) {
      setVoiceLoadMsg(err instanceof Error ? err.message : 'Voice test failed.');
    } finally {
      setTestingVoice(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      geminiApiKey: draft.geminiApiKey.trim(),
      elevenLabsApiKey: draft.elevenLabsApiKey.trim(),
      elevenLabsVoiceId: draft.elevenLabsVoiceId.trim() || DEFAULT_ELEVENLABS_VOICE_ID,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Assistant Settings and Bring Your Own Key"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-[#0D1420] shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-slate-100">
              API Settings (BYOK)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto obsidian-scroll">
          {/* Beginner-friendly Google AI Studio helper note */}
          <div className="rounded-xl border border-cyan-500/25 bg-[#070B12] p-3.5 space-y-1.5 text-xs">
            <p className="font-medium text-cyan-300">
              How to get a free Google Gemini API Key
            </p>
            <p className="text-slate-300 leading-relaxed">
              1. Visit <span className="font-mono-tabular text-cyan-200">aistudio.google.com/apikey</span> and sign in with your Google account.
              <br />
              2. Click <strong>Create API key</strong>, copy the key, and paste it below.
              <br />
              3. Your key stays safely in your browser&apos;s local storage—nothing is shared publicly.
            </p>
          </div>

          {/* Gemini BYOK */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="byok-gemini" className="text-xs font-medium text-slate-200">
                Google Gemini API Key (Free or Paid)
              </label>
              <span className="text-[11px] text-slate-400">
                {draft.geminiApiKey.trim()
                  ? 'Using your custom key'
                  : hasServerGeminiKey
                    ? 'Default key active (optional override)'
                    : 'Paste key to start'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="byok-gemini"
                  type={showGeminiKey ? 'text' : 'password'}
                  value={draft.geminiApiKey}
                  onChange={(e) => setDraft((d) => ({ ...d, geminiApiKey: e.target.value }))}
                  placeholder="AIza... (paste your Gemini API key)"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full pl-3 pr-10 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs font-mono-tabular text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
                />
                <button
                  type="button"
                  onClick={() => setShowGeminiKey((s) => !s)}
                  aria-label={showGeminiKey ? 'Hide Gemini key' : 'Show Gemini key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                >
                  {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              {draft.geminiApiKey && (
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, geminiApiKey: '' }))}
                  title="Clear Gemini key"
                  className="p-2 rounded-lg border border-slate-800 text-slate-400 hover:text-rose-300 hover:border-rose-500/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* ElevenLabs BYOK */}
          <div className="space-y-2 pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="byok-eleven" className="text-xs font-medium text-slate-200">
                ElevenLabs API Key (Live Voice Synthesis)
              </label>
              <span className="text-[11px] text-slate-400">
                {draft.elevenLabsApiKey.trim()
                  ? 'Custom key entered'
                  : hasServerElevenLabsKey
                    ? 'Server key active'
                    : 'Paste key for voice playback'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="byok-eleven"
                  type={showElevenKey ? 'text' : 'password'}
                  value={draft.elevenLabsApiKey}
                  onChange={(e) => setDraft((d) => ({ ...d, elevenLabsApiKey: e.target.value }))}
                  placeholder="sk_... (ElevenLabs API key)"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full pl-3 pr-10 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs font-mono-tabular text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
                />
                <button
                  type="button"
                  onClick={() => setShowElevenKey((s) => !s)}
                  aria-label={showElevenKey ? 'Hide ElevenLabs key' : 'Show ElevenLabs key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                >
                  {showElevenKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              {draft.elevenLabsApiKey && (
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, elevenLabsApiKey: '' }))}
                  title="Clear ElevenLabs key"
                  className="p-2 rounded-lg border border-slate-800 text-slate-400 hover:text-rose-300 hover:border-rose-500/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Voice Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="voice-select" className="text-xs font-medium text-slate-200">
                ElevenLabs Voice (Multilingual v2 — বাংলা + English)
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleTestVoice}
                  disabled={testingVoice}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-cyan-200 disabled:opacity-50"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>{testingVoice ? 'Testing...' : 'Test voice'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadVoices}
                  disabled={loadingVoices}
                  className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingVoices ? 'animate-spin' : ''}`} />
                  <span>Load my voices</span>
                </button>
              </div>
            </div>
            <select
              id="voice-select"
              value={
                voices.some((v) => v.voice_id === draft.elevenLabsVoiceId)
                  ? draft.elevenLabsVoiceId
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) {
                  setDraft((d) => ({ ...d, elevenLabsVoiceId: e.target.value }));
                }
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-cyan-500/60"
            >
              {voices.map((v) => (
                <option key={v.voice_id} value={v.voice_id}>
                  {v.name}
                </option>
              ))}
              {!voices.some((v) => v.voice_id === draft.elevenLabsVoiceId) && (
                <option value="">Custom Voice ID ({draft.elevenLabsVoiceId})</option>
              )}
            </select>
            <input
              type="text"
              value={draft.elevenLabsVoiceId}
              onChange={(e) => setDraft((d) => ({ ...d, elevenLabsVoiceId: e.target.value }))}
              placeholder="Or paste custom ElevenLabs Voice ID"
              className="w-full px-3 py-1.5 rounded-lg bg-[#070B12] border border-slate-800 text-xs font-mono-tabular text-slate-300 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60"
            />
            {voiceLoadMsg && <p className="text-[11px] text-cyan-300">{voiceLoadMsg}</p>}
          </div>

          {/* Speech Language & Auto-Speak */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
            <div className="space-y-1.5">
              <label htmlFor="speech-lang" className="text-xs font-medium text-slate-200">
                Speech &amp; Reply Language
              </label>
              <select
                id="speech-lang"
                value={draft.speechLang}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    speechLang: e.target.value as UserSettings['speechLang'],
                  }))
                }
                className="w-full px-3 py-2 rounded-lg bg-[#070B12] border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-cyan-500/60"
              >
                <option value="auto">Auto (বাংলা + English)</option>
                <option value="bn-BD">বাংলা (Bengali)</option>
                <option value="en-US">English</option>
              </select>
            </div>

            <div className="flex items-center justify-between sm:justify-start sm:gap-3 pt-5">
              <input
                id="auto-speak-toggle"
                type="checkbox"
                checked={draft.autoSpeak}
                onChange={(e) => setDraft((d) => ({ ...d, autoSpeak: e.target.checked }))}
                className="w-4 h-4 accent-cyan-400 rounded"
              />
              <label htmlFor="auto-speak-toggle" className="text-xs text-slate-200 cursor-pointer">
                Auto-speak AI replies
              </label>
            </div>
          </div>

          {/* Voice Pitch & Speech Rate Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="speech-rate-slider" className="text-xs font-medium text-slate-200">
                  Speech Rate
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono-tabular text-cyan-300">
                    {(draft.speechRate ?? 1.0).toFixed(2)}x
                  </span>
                  {(draft.speechRate ?? 1.0) !== 1.0 && (
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, speechRate: 1.0 }))}
                      className="text-[11px] text-slate-400 hover:text-slate-200"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                id="speech-rate-slider"
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={draft.speechRate ?? 1.0}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, speechRate: parseFloat(e.target.value) }))
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono-tabular">
                <span>Slower (0.7x)</span>
                <span>Normal</span>
                <span>Faster (1.4x)</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="voice-pitch-slider" className="text-xs font-medium text-slate-200">
                  Voice Pitch
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono-tabular text-cyan-300">
                    {(draft.voicePitch ?? 1.0).toFixed(2)}
                  </span>
                  {(draft.voicePitch ?? 1.0) !== 1.0 && (
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, voicePitch: 1.0 }))}
                      className="text-[11px] text-slate-400 hover:text-slate-200"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                id="voice-pitch-slider"
                type="range"
                min={0.7}
                max={1.3}
                step={0.05}
                value={draft.voicePitch ?? 1.0}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, voicePitch: parseFloat(e.target.value) }))
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono-tabular">
                <span>Deeper (0.70)</span>
                <span>Normal</span>
                <span>Higher (1.30)</span>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
