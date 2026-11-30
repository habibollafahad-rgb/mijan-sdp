import { type RefObject, useEffect, useRef } from 'react';
import { Mic, MicOff, Square, Volume2 } from 'lucide-react';
import { PERSONAS, type PersonaId, type VoiceState } from '../types/assistant';

interface HologramCoreProps {
  persona: PersonaId;
  studentName: string;
  voiceState: VoiceState;
  interimTranscript: string;
  audioLevelRef: RefObject<number>;
  frequencyBinsRef: RefObject<Uint8Array>;
  onSelectPersona: (id: PersonaId) => void;
  onToggleMic: () => void;
  onStopSpeaking: () => void;
}

const STATE_META: Record<VoiceState, { label: string; subtext: string; accentClass: string }> = {
  idle: {
    label: 'Ready',
    subtext: 'Start Voice Talk or type a study question',
    accentClass: 'text-slate-300',
  },
  listening: {
    label: 'Listening',
    subtext: 'Speak naturally in বাংলা or English',
    accentClass: 'text-cyan-300',
  },
  thinking: {
    label: 'Thinking',
    subtext: 'মিজান is preparing a clear explanation',
    accentClass: 'text-amber-300',
  },
  speaking: {
    label: 'Speaking',
    subtext: 'Live voice response active',
    accentClass: 'text-cyan-300',
  },
};

export function HologramCore({
  persona,
  studentName,
  voiceState,
  interimTranscript,
  audioLevelRef,
  frequencyBinsRef,
  onSelectPersona,
  onToggleMic,
  onStopSpeaking,
}: HologramCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedLevelRef = useRef(0);
  const phaseRef = useRef(0);

  const personaConfig = PERSONAS[persona];
  const stateInfo = STATE_META[voiceState];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationId = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const size = Math.min(parent.clientWidth, parent.clientHeight, 380);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const renderFrame = () => {
      const width = canvas.clientWidth || 340;
      const height = canvas.clientHeight || 340;
      const cx = width / 2;
      const cy = height / 2;
      const baseRadius = Math.min(width, height) * 0.25;

      const rawLevel = audioLevelRef.current ?? 0;
      const bins = frequencyBinsRef.current;
      smoothedLevelRef.current += (rawLevel - smoothedLevelRef.current) * 0.22;
      const level = smoothedLevelRef.current;

      const speedMult =
        voiceState === 'speaking'
          ? 2.2
          : voiceState === 'listening'
            ? 1.6
            : voiceState === 'thinking'
              ? 2.8
              : 0.65;

      if (!prefersReducedMotion) {
        phaseRef.current += 0.014 * speedMult * personaConfig.coreRingSpeed;
      }
      const t = phaseRef.current;

      ctx.clearRect(0, 0, width, height);

      // Deep obsidian outer ambient halo
      const outerGlow = ctx.createRadialGradient(cx, cy, baseRadius * 0.2, cx, cy, baseRadius * 1.95);
      const glowAlpha =
        voiceState === 'speaking' || voiceState === 'listening'
          ? 0.24 + level * 0.28
          : voiceState === 'thinking'
            ? 0.2
            : 0.12;
      outerGlow.addColorStop(0, `rgba(34, 211, 238, ${glowAlpha})`);
      outerGlow.addColorStop(0.5, `rgba(6, 182, 212, ${glowAlpha * 0.35})`);
      outerGlow.addColorStop(1, 'rgba(7, 11, 18, 0)');
      ctx.fillStyle = outerGlow;
      ctx.fillRect(0, 0, width, height);

      // Live 64-bar radial audio waveform visualizer
      const barCount = 64;
      const waveformRadius = baseRadius * (1.22 + level * 0.14);
      ctx.save();
      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
        const binVal = bins && bins.length > 0 ? bins[i % bins.length] / 255 : 0;
        const harmonicIdle =
          voiceState === 'thinking'
            ? 0.18 + 0.12 * Math.sin(t * 2.5 + i * 0.35)
            : 0.06 + 0.04 * Math.sin(t * 1.2 + i * 0.25);

        const amplitude =
          voiceState === 'speaking' || voiceState === 'listening'
            ? Math.max(harmonicIdle * 0.6, binVal * 0.95 + level * 0.2)
            : harmonicIdle;

        const barLen = 4 + amplitude * (baseRadius * 0.58);
        const x1 = cx + Math.cos(angle) * waveformRadius;
        const y1 = cy + Math.sin(angle) * waveformRadius;
        const x2 = cx + Math.cos(angle) * (waveformRadius + barLen);
        const y2 = cy + Math.sin(angle) * (waveformRadius + barLen);

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineWidth = voiceState === 'speaking' || voiceState === 'listening' ? 2.2 : 1.5;
        const alpha =
          voiceState === 'speaking' || voiceState === 'listening'
            ? 0.35 + amplitude * 0.65
            : 0.22 + amplitude * 0.35;
        ctx.strokeStyle =
          voiceState === 'thinking'
            ? `rgba(245, 158, 11, ${alpha})`
            : `rgba(34, 211, 238, ${alpha})`;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();

      // Rotating precision holographic orbital rings
      const ringCount = personaConfig.coreFilamentCount;
      for (let r = 0; r < ringCount; r++) {
        ctx.save();
        ctx.translate(cx, cy);
        const tilt = r % 2 === 0 ? 1 : -1;
        ctx.rotate(t * (0.45 + r * 0.2) * tilt);
        const radius = baseRadius * (0.94 + r * 0.12 + level * 0.08);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, radius * (0.86 + 0.08 * Math.sin(t + r)), r * 0.6, 0, Math.PI * 1.55);
        ctx.lineWidth = 1.25;
        ctx.strokeStyle =
          voiceState === 'thinking'
            ? `rgba(251, 191, 36, ${0.28 + r * 0.1})`
            : `rgba(34, 211, 238, ${0.28 + level * 0.35})`;
        ctx.stroke();
        ctx.restore();
      }

      // Organic energy filament wave inside core
      const coreRadius = baseRadius * (0.72 + level * 0.12 + Math.sin(t * 1.6) * 0.02);
      ctx.save();
      ctx.beginPath();
      const points = 72;
      for (let p = 0; p <= points; p++) {
        const theta = (p / points) * Math.PI * 2;
        const ripple =
          Math.sin(theta * 4 + t * 2.2) * (2.5 + level * 9) +
          Math.cos(theta * 3 - t * 1.7) * (1.8 + level * 6);
        const rad = coreRadius + ripple;
        const px = cx + Math.cos(theta) * rad;
        const py = cy + Math.sin(theta) * rad;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const coreGradient = ctx.createRadialGradient(
        cx - coreRadius * 0.22,
        cy - coreRadius * 0.22,
        coreRadius * 0.1,
        cx,
        cy,
        coreRadius * 1.15
      );
      if (voiceState === 'thinking') {
        coreGradient.addColorStop(0, 'rgba(254, 243, 199, 0.9)');
        coreGradient.addColorStop(0.4, 'rgba(245, 158, 11, 0.45)');
        coreGradient.addColorStop(1, 'rgba(13, 20, 32, 0.85)');
      } else {
        coreGradient.addColorStop(0, 'rgba(207, 250, 254, 0.95)');
        coreGradient.addColorStop(0.38, 'rgba(34, 211, 238, 0.48)');
        coreGradient.addColorStop(0.75, 'rgba(8, 145, 178, 0.22)');
        coreGradient.addColorStop(1, 'rgba(13, 20, 32, 0.88)');
      }
      ctx.fillStyle = coreGradient;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle =
        voiceState === 'thinking' ? 'rgba(251, 191, 36, 0.7)' : 'rgba(103, 232, 249, 0.72)';
      ctx.stroke();
      ctx.restore();

      // Inner crisp focal ring
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius * 0.34 + level * 6, 0, Math.PI * 2);
      ctx.fillStyle =
        voiceState === 'thinking' ? 'rgba(254, 243, 199, 0.4)' : 'rgba(165, 243, 252, 0.35)';
      ctx.fill();

      if (!prefersReducedMotion) {
        animationId = requestAnimationFrame(renderFrame);
      }
    };

    animationId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
    };
  }, [audioLevelRef, frequencyBinsRef, personaConfig, voiceState]);

  return (
    <section className="flex flex-col items-center justify-between h-full px-6 py-5 bg-[#070B12] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 45%, rgba(34, 211, 238, 0.08) 0%, transparent 62%)',
        }}
      />

      {/* Top Greeting & Style Switcher */}
      <div className="relative z-10 w-full flex flex-col items-center text-center gap-3">
        <div className="space-y-0.5">
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">
            হ্যালো, {studentName || 'মিজান'}
          </h1>
          <p className="text-xs text-slate-400">
            আজ আমরা একসাথে সহজভাবে শিখব এবং লক্ষ্য পূরণ করব
          </p>
        </div>

        <div
          role="group"
          aria-label="Assistant conversation style"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0D1420] border border-slate-800/90"
        >
          {(Object.values(PERSONAS) as Array<(typeof PERSONAS)[PersonaId]>).map((p) => {
            const active = persona === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPersona(p.id)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#12263A] text-cyan-300 border border-cyan-500/35'
                    : 'text-slate-400 hover:text-slate-100 border border-transparent'
                }`}
              >
                {p.shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Central Holographic Avatar & Audio Waveform Canvas */}
      <div className="relative z-10 flex-1 w-full flex items-center justify-center min-h-[240px] max-h-[390px]">
        <canvas
          ref={canvasRef}
          aria-label="Holographic AI core and live audio waveform visualizer"
          className="block select-none"
        />
      </div>

      {/* Voice Control Deck & Live State */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-3.5 pb-1">
        <div className="flex flex-col items-center text-center gap-1 min-h-[42px]">
          <div className="flex items-center gap-2 text-sm font-medium">
            {voiceState === 'speaking' && <Volume2 className="w-4 h-4 text-cyan-400" />}
            {voiceState === 'listening' && <Mic className="w-4 h-4 text-cyan-400" />}
            <span className={stateInfo.accentClass}>{stateInfo.label}</span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-slate-400">{stateInfo.subtext}</span>
          </div>
          {interimTranscript && (
            <p className="text-sm text-cyan-200/90 max-w-sm truncate px-3">
              “{interimTranscript}”
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleMic}
            disabled={voiceState === 'thinking'}
            className={`inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              voiceState === 'listening'
                ? 'bg-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.4)] hover:bg-cyan-300'
                : 'bg-[#0D1420] text-slate-100 border border-cyan-500/40 shadow-[0_0_20px_rgba(34,211,238,0.12)] hover:border-cyan-400 hover:text-cyan-200 disabled:opacity-50'
            }`}
          >
            {voiceState === 'listening' ? (
              <>
                <MicOff className="w-4 h-4" />
                <span>Stop Voice Talk</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 text-cyan-400" />
                <span>Start Voice Talk</span>
              </>
            )}
          </button>

          {voiceState === 'speaking' && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium bg-[#0D1420] text-rose-300 border border-rose-500/40 hover:bg-rose-500/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Audio</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
