// Audio greeting helper for successful student barcode scans ("Ahlan wa Sahlan")

let sharedAudioCtx: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
};

export const unlockScanAudioEngine = () => {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  } catch {
    // ignore autoplay restriction errors
  }
};

export const playWelcomeMelody = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    const startTime = ctx.currentTime;

    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = startTime + index * 0.085;
      const duration = index === notes.length - 1 ? 0.28 : 0.14;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.14, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    });
  } catch {
    // ignore Web Audio playback errors
  }
};

export const playScanErrorTone = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const tones = [392.0, 293.66];
    const startTime = ctx.currentTime;
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = startTime + idx * 0.12;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.12, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  } catch {
    // ignore
  }
};

export const playAhlanWaSahlanAudio = (studentName?: string) => {
  playWelcomeMelody();

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }

  const speakGreeting = () => {
    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const cleanName = (studentName || '').trim();
      const text = cleanName
        ? `Ahlan wa sahlan, ${cleanName}`
        : 'Ahlan wa sahlan';

      const utterance = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      const idVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('id')) ||
        voices.find((v) => v.lang.toLowerCase().includes('id-id')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('ms')) ||
        voices[0];

      if (idVoice) {
        utterance.voice = idVoice;
      }
      utterance.lang = idVoice?.lang || 'id-ID';
      utterance.rate = 0.96;
      utterance.pitch = 1.06;
      utterance.volume = 1.0;

      synth.speak(utterance);
    } catch {
      // ignore speech synthesis restrictions
    }
  };

  window.setTimeout(speakGreeting, 180);
};
