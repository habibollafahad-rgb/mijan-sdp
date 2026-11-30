import { useCallback, useEffect, useRef, useState } from 'react';
import { PERSONAS, type PersonaId, type UserSettings, type VoiceState } from '../types/assistant';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface UseVoiceEngineOptions {
  settings: UserSettings;
  persona: PersonaId;
  onTranscriptReady: (text: string) => void;
  onVoiceError: (message: string) => void;
}

export function useVoiceEngine({
  settings,
  persona,
  onTranscriptReady,
  onVoiceError,
}: UseVoiceEngineOptions) {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  // Live audio telemetry refs read at 60fps by the HologramCore canvas
  const audioLevelRef = useRef<number>(0);
  const frequencyBinsRef = useRef<Uint8Array<ArrayBuffer>>(
    new Uint8Array(new ArrayBuffer(64))
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const finalSpeechBufferRef = useRef<string>('');
  const listeningActiveRef = useRef<boolean>(false);

  const activeBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    if (!analyserRef.current) {
      const analyser = audioCtxRef.current.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      analyserRef.current = analyser;
    }
    return { ctx: audioCtxRef.current, analyser: analyserRef.current };
  }, []);

  const stopMeterLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    audioLevelRef.current = 0;
    frequencyBinsRef.current.fill(0);
  }, []);

  const startMeterLoop = useCallback(() => {
    stopMeterLoop();
    const tick = () => {
      const analyser = analyserRef.current;
      if (analyser) {
        const bins = frequencyBinsRef.current;
        analyser.getByteFrequencyData(bins);
        let sum = 0;
        for (let i = 0; i < bins.length; i++) {
          sum += bins[i];
        }
        const avg = sum / (bins.length * 255);
        audioLevelRef.current = Math.min(1, avg * 1.9);
      }
      rafIdRef.current = requestAnimationFrame(tick);
    };
    rafIdRef.current = requestAnimationFrame(tick);
  }, [stopMeterLoop]);

  const stopSpeaking = useCallback(() => {
    if (activeBufferSourceRef.current) {
      try {
        activeBufferSourceRef.current.onended = null;
        activeBufferSourceRef.current.stop();
        activeBufferSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      activeBufferSourceRef.current = null;
    }
    setSpeakingMessageId(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (!listeningActiveRef.current) {
      stopMeterLoop();
      setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev));
    }
  }, [stopMeterLoop]);

  const speakWithBrowserFallback = useCallback(
    (rawText: string, messageId?: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setSpeakingMessageId(null);
        setVoiceState('idle');
        return;
      }

      const clean = rawText
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/[#*`_]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1200);

      if (!clean) {
        setSpeakingMessageId(null);
        setVoiceState('idle');
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      const hasBengali = /[\u0980-\u09FF]/.test(clean);
      utterance.lang = hasBengali ? 'bn-BD' : 'en-US';
      utterance.rate = Math.min(2, Math.max(0.5, settings.speechRate ?? 1.0));
      utterance.pitch = Math.min(2, Math.max(0.5, settings.voicePitch ?? 1.0));

      setVoiceState('speaking');
      if (messageId) setSpeakingMessageId(messageId);

      // Drive live waveform cadence while browser synthesis speaks
      stopMeterLoop();
      let phase = 0;
      const animateFallbackWave = () => {
        if (!window.speechSynthesis.speaking) return;
        phase += 0.14;
        const level = 0.25 + 0.25 * Math.abs(Math.sin(phase)) + 0.15 * Math.abs(Math.cos(phase * 1.7));
        audioLevelRef.current = level;
        const bins = frequencyBinsRef.current;
        for (let i = 0; i < bins.length; i++) {
          bins[i] = Math.min(
            255,
            Math.round((0.3 + 0.5 * Math.abs(Math.sin(phase + i * 0.25))) * level * 255)
          );
        }
        rafIdRef.current = requestAnimationFrame(animateFallbackWave);
      };

      utterance.onstart = () => {
        rafIdRef.current = requestAnimationFrame(animateFallbackWave);
      };
      utterance.onend = () => {
        setSpeakingMessageId(null);
        if (!listeningActiveRef.current) {
          stopMeterLoop();
          setVoiceState('idle');
        }
      };
      utterance.onerror = () => {
        setSpeakingMessageId(null);
        if (!listeningActiveRef.current) {
          stopMeterLoop();
          setVoiceState('idle');
        }
      };

      window.speechSynthesis.speak(utterance);
      rafIdRef.current = requestAnimationFrame(animateFallbackWave);
    },
    [settings.speechRate, settings.voicePitch, stopMeterLoop]
  );

  const speakText = useCallback(
    async (text: string, messageId?: string) => {
      stopSpeaking();
      const trimmed = text.trim();
      if (!trimmed) return;

      try {
        setVoiceState('speaking');
        if (messageId) setSpeakingMessageId(messageId);

        const personaCfg = PERSONAS[persona];
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (settings.elevenLabsApiKey.trim()) {
          headers['x-elevenlabs-key'] = settings.elevenLabsApiKey.trim();
        }

        const res = await fetch('/api/tts', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            text: trimmed,
            voiceId: settings.elevenLabsVoiceId,
            stability: personaCfg.voiceStability,
            similarityBoost: personaCfg.voiceSimilarity,
          }),
        });

        if (res.status === 400) {
          // ElevenLabs key not configured: gracefully fall back to browser voice
          speakWithBrowserFallback(trimmed, messageId);
          return;
        }

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(
            errJson.error || 'ElevenLabs voice playback failed. Check your API key in Settings.'
          );
        }

        const arrayBuffer = await res.arrayBuffer();
        const { ctx, analyser } = ensureAudioContext();
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.playbackRate.value = Math.min(1.4, Math.max(0.7, settings.speechRate ?? 1.0));
        source.detune.value = Math.round(((settings.voicePitch ?? 1.0) - 1.0) * 1200);
        source.connect(analyser);
        analyser.connect(ctx.destination);

        activeBufferSourceRef.current = source;
        startMeterLoop();

        source.onended = () => {
          if (activeBufferSourceRef.current === source) {
            activeBufferSourceRef.current = null;
            setSpeakingMessageId(null);
            if (!listeningActiveRef.current) {
              stopMeterLoop();
              setVoiceState('idle');
            }
          }
        };

        source.start(0);
      } catch (err) {
        setSpeakingMessageId(null);
        stopMeterLoop();
        setVoiceState('idle');
        const msg = err instanceof Error ? err.message : 'Unable to play voice response.';
        onVoiceError(msg);
      }
    },
    [
      ensureAudioContext,
      onVoiceError,
      persona,
      settings.elevenLabsApiKey,
      settings.elevenLabsVoiceId,
      settings.speechRate,
      settings.voicePitch,
      speakWithBrowserFallback,
      startMeterLoop,
      stopMeterLoop,
      stopSpeaking,
    ]
  );

  const cleanupMicResources = useCallback(() => {
    listeningActiveRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }
    stopMeterLoop();
  }, [stopMeterLoop]);

  const transcribeRecordedAudio = useCallback(
    async (blob: Blob) => {
      if (blob.size < 800) {
        setVoiceState('idle');
        return;
      }
      setVoiceState('thinking');
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const result = typeof reader.result === 'string' ? reader.result : '';
            const commaIdx = result.indexOf(',');
            resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
          };
          reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
          reader.readAsDataURL(blob);
        });

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (settings.geminiApiKey.trim()) {
          headers['x-gemini-key'] = settings.geminiApiKey.trim();
        }

        const res = await fetch('/api/transcribe', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            audioBase64: base64,
            mimeType: blob.type || 'audio/webm',
            speechLang: settings.speechLang,
          }),
        });
        const data = (await res.json()) as { text?: string; error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Voice transcription failed.');
        }
        const text = (data.text || '').trim();
        if (text) {
          onTranscriptReady(text);
        } else {
          setVoiceState('idle');
        }
      } catch (err) {
        setVoiceState('idle');
        onVoiceError(err instanceof Error ? err.message : 'Unable to transcribe audio.');
      }
    },
    [onTranscriptReady, onVoiceError, settings.geminiApiKey, settings.speechLang]
  );

  const stopListening = useCallback(() => {
    if (!listeningActiveRef.current) return;
    listeningActiveRef.current = false;

    const capturedSpeech = finalSpeechBufferRef.current.trim();
    const recorder = mediaRecorderRef.current;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }

    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        mediaRecorderRef.current = null;
        cleanupMicResources();
        setInterimTranscript('');

        if (capturedSpeech) {
          onTranscriptReady(capturedSpeech);
        } else if (chunks.length > 0) {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          void transcribeRecordedAudio(blob);
        } else {
          setVoiceState('idle');
        }
      };
      recorder.stop();
    } else {
      cleanupMicResources();
      setInterimTranscript('');
      if (capturedSpeech) {
        onTranscriptReady(capturedSpeech);
      } else {
        setVoiceState('idle');
      }
    }
  }, [cleanupMicResources, onTranscriptReady, transcribeRecordedAudio]);

  const startListening = useCallback(async () => {
    if (listeningActiveRef.current) {
      stopListening();
      return;
    }

    stopSpeaking();
    finalSpeechBufferRef.current = '';
    setInterimTranscript('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      listeningActiveRef.current = true;
      setVoiceState('listening');

      const { ctx, analyser } = ensureAudioContext();
      // Disconnect destination from analyser while recording to avoid mic feedback
      try {
        analyser.disconnect();
      } catch {
        // not connected
      }
      const micSource = ctx.createMediaStreamSource(stream);
      micSource.connect(analyser);
      micSourceRef.current = micSource;
      startMeterLoop();

      // Start MediaRecorder backup so Gemini audio transcription works in every browser
      if (typeof MediaRecorder !== 'undefined') {
        try {
          const recorder = new MediaRecorder(stream);
          recordedChunksRef.current = [];
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              recordedChunksRef.current.push(ev.data);
            }
          };
          recorder.start(250);
          mediaRecorderRef.current = recorder;
        } catch {
          mediaRecorderRef.current = null;
        }
      }

      // Start Web Speech API for live interim captions when available
      const RecognitionCtor = getSpeechRecognitionCtor();
      if (RecognitionCtor) {
        const recognition = new RecognitionCtor();
        recognition.lang = settings.speechLang === 'en-US' ? 'en-US' : 'bn-BD';
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onresult = (event) => {
          let finalText = '';
          let interim = '';
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            const transcript = res[0]?.transcript ?? '';
            if (res.isFinal) {
              finalText += `${transcript} `;
            } else {
              interim += transcript;
            }
          }
          finalSpeechBufferRef.current = finalText.trim();
          setInterimTranscript(`${finalText}${interim}`.trim());
        };

        recognition.onerror = () => {
          // MediaRecorder fallback remains active automatically
        };

        recognition.onend = () => {
          if (listeningActiveRef.current && finalSpeechBufferRef.current.trim()) {
            stopListening();
          }
        };

        recognitionRef.current = recognition;
        try {
          recognition.start();
        } catch {
          recognitionRef.current = null;
        }
      }
    } catch (err) {
      cleanupMicResources();
      setVoiceState('idle');
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow mic access in your browser to use live voice.'
          : 'Could not access microphone.';
      onVoiceError(msg);
    }
  }, [
    cleanupMicResources,
    ensureAudioContext,
    onVoiceError,
    settings.speechLang,
    startMeterLoop,
    stopListening,
    stopSpeaking,
  ]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      cleanupMicResources();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, [cleanupMicResources, stopSpeaking]);

  return {
    voiceState,
    setVoiceState,
    interimTranscript,
    speakingMessageId,
    audioLevelRef,
    frequencyBinsRef,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
  };
}
