/*
 HOPOMO VOICE ENHANCER v3 — Voice Message Edition (no npm packages)
 Designed for voice notes / PTT (NOT live calls).
 Features:
 - Zero-wait live recording OR ultra-fast OfflineAudioContext render on stop
 - Adaptive noise floor + soft gate + de-esser + speech EQ + compressor + limiter
 - Auto-fallback if AudioWorklet is unavailable
 - Returns { blob, mimeType, durationMs, url } ready for upload/playback
*/

export type VoicePresetName = 'natural' | 'studio' | 'noisy' | 'broadcast';

export interface VoicePresetConfig {
  floor: number;
  gate: number;
  deess: number;
  target: number;
  mud: number;
  presence: number;
  air: number;
  ratio: number;
  hpFreq: number;
  noiseAlpha: number;
}

export interface VoiceMessageResult {
  blob: Blob;
  mimeType: string;
  durationMs: number;
  url: string;
}

export interface VoiceRecorderSession {
  preset: VoicePresetName;
  setPreset: (preset: VoicePresetName) => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  getLevel: () => number; // 0..1 for UI wave/meter
  cancel: () => Promise<void>;
  finish: (opts?: {
    fastOfflinePass?: boolean; // true = extra clean offline pass on stop
    trimSilence?: boolean;   // trim dead start/end padding
  }) => Promise<VoiceMessageResult>;
}

const WORKLET_CODE = `
class HopomoVoiceMsgDSP extends AudioWorkletProcessor {
  constructor() {
    super();
    const N = this.N = 512;
    this.win = new Float32Array(N);
    for (let i = 0; i < N; i++) this.win[i] = Math.sin((Math.PI * i) / N);

    this.inBuf = new Float32Array(N);
    this.outAccum = new Float32Array(N * 2);
    this.re = new Float32Array(N);
    this.im = new Float32Array(N);

    const bins = (N >> 1) + 1;
    this.smoothPow = new Float32Array(bins);
    this.noisePow = new Float32Array(bins);
    this.prevGain = new Float32Array(bins);
    this.prevGain.fill(1);

    this.frame = 0;
    this.hang = 0;
    this.agc = 1;
    this.gate = 1;
    this.muted = false;

    this.p = {
      floor: 0.12,
      gate: 0.14,
      deess: 0.6,
      target: 0.13,
      noiseAlpha: 0.008,
    };

    this.port.onmessage = (e) => {
      if (!e.data) return;
      if (typeof e.data.muted === 'boolean') {
        this.muted = e.data.muted;
        return;
      }
      Object.assign(this.p, e.data);
    };
  }

  fft(re, im, inv) {
    const N = this.N;
    for (let i = 1, j = 0; i < N; i++) {
      let b = N >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= N; len <<= 1) {
      const ang = (inv ? 2 : -2) * Math.PI / len;
      const wReStep = Math.cos(ang), wImStep = Math.sin(ang);
      for (let i = 0; i < N; i += len) {
        let wRe = 1, wIm = 0;
        const half = len >> 1;
        for (let j = 0; j < half; j++) {
          const uRe = re[i + j], uIm = im[i + j];
          const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
          const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
          re[i + j] = uRe + vRe; im[i + j] = uIm + vIm;
          re[i + j + half] = uRe - vRe; im[i + j + half] = uIm - vIm;
          const nr = wRe * wReStep - wIm * wImStep;
          wIm = wRe * wImStep + wIm * wReStep;
          wRe = nr;
        }
      }
    }
    if (inv) {
      const invN = 1 / N;
      for (let i = 0; i < N; i++) { re[i] *= invN; im[i] *= invN; }
    }
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];
    if (!output) return true;

    if (this.muted) {
      output.fill(0);
      return true;
    }

    const H = output.length, N = this.N, bins = (N >> 1) + 1, p = this.p;
    this.inBuf.copyWithin(0, H);
    if (input) {
      const copyLen = Math.min(H, input.length);
      this.inBuf.set(input.subarray(input.length - copyLen), N - copyLen);
      if (copyLen < H) this.inBuf.fill(0, N - H, N - copyLen);
    } else {
      this.inBuf.fill(0, N - H);
    }

    const re = this.re, im = this.im, win = this.win;
    for (let i = 0; i < N; i++) { re[i] = this.inBuf[i] * win[i]; im[i] = 0; }
    this.fft(re, im, false);

    let snrSum = 0, hiE = 1e-12, totE = 1e-12;
    const sibBin = Math.floor(N * 0.14);

    for (let k = 0; k < bins; k++) {
      const pw = re[k] * re[k] + im[k] * im[k];
      totE += pw;
      if (k >= sibBin) hiE += pw;

      const sp = 0.82 * this.smoothPow[k] + 0.18 * pw;
      this.smoothPow[k] = sp;

      if (this.frame < 12) {
        this.noisePow[k] = this.frame === 0 ? sp : Math.min(this.noisePow[k] || sp, sp);
      } else {
        const n = this.noisePow[k] || 1e-9;
        if (sp < n * 1.75) {
          const alpha = sp < n ? 0.18 : p.noiseAlpha;
          this.noisePow[k] = n * (1 - alpha) + sp * alpha;
        }
      }
      snrSum += sp / (this.noisePow[k] * 2.4 + 1e-9);
    }
    this.frame++;

    const isSpeech = (snrSum / bins) > 2.0;
    const deessMult = (hiE / totE) > 0.36 ? Math.max(0.25, 1 - 0.65 * p.deess) : 1;

    for (let k = 0; k < bins; k++) {
      const post = (re[k] * re[k] + im[k] * im[k]) / (this.noisePow[k] * 2.4 + 1e-9);
      const prio = Math.max(0, post - 1);
      let g = Math.max(p.floor, prio / (prio + 1));
      if (k >= sibBin) g *= deessMult;
      g = 0.68 * this.prevGain[k] + 0.32 * g;
      this.prevGain[k] = g;
      re[k] *= g; im[k] *= g;
      if (k > 0 && k < (N >> 1)) { re[N - k] = re[k]; im[N - k] = -im[k]; }
    }

    this.fft(re, im, true);
    const acc = this.outAccum;
    acc.copyWithin(0, H);
    acc.fill(0, acc.length - H);
    for (let i = 0; i < N; i++) acc[i] += re[i] * win[i] * 0.5;

    let sq = 0;
    for (let i = 0; i < H; i++) sq += acc[i] * acc[i];
    const rms = Math.sqrt(sq / H);

    if (isSpeech && rms > 0.002) {
      this.hang = Math.ceil((sampleRate / H) * 0.3);
      const wantAgc = Math.min(4.2, Math.max(0.45, p.target / Math.max(rms, 1e-4)));
      this.agc += (wantAgc - this.agc) * (wantAgc < this.agc ? 0.1 : 0.02);
    } else if (this.hang > 0) {
      this.hang--;
    }

    const targetGate = this.hang > 0 ? 1 : p.gate;
    for (let i = 0; i < H; i++) {
      this.gate += (targetGate - this.gate) * (targetGate > this.gate ? 0.04 : 0.006);
      const s = acc[i] * this.gate * this.agc;
      output[i] = s > 1 ? 1 : s < -1 ? -1 : s;
    }
    return true;
  }
}
registerProcessor('hopomo-voice-msg-dsp', HopomoVoiceMsgDSP);
`;

export const VOICE_PRESETS: Record<VoicePresetName, VoicePresetConfig> = {
  natural:   { floor: 0.25, gate: 0.35, deess: 0.30, target: 0.10, mud: -1.0, presence: 1.5, air: 1.0, ratio: 2.0, hpFreq: 80,  noiseAlpha: 0.005 },
  studio:    { floor: 0.12, gate: 0.14, deess: 0.60, target: 0.13, mud: -3.0, presence: 4.0, air: 3.0, ratio: 3.5, hpFreq: 85,  noiseAlpha: 0.008 },
  noisy:     { floor: 0.04, gate: 0.05, deess: 0.65, target: 0.12, mud: -4.5, presence: 3.5, air: 0.5, ratio: 3.2, hpFreq: 110, noiseAlpha: 0.016 },
  broadcast: { floor: 0.08, gate: 0.08, deess: 0.75, target: 0.15, mud: -3.5, presence: 5.0, air: 4.0, ratio: 4.5, hpFreq: 95,  noiseAlpha: 0.010 },
};

const workletReady = new WeakSet<BaseAudioContext>();

async function loadWorklet(ctx: BaseAudioContext): Promise<boolean> {
  if (!ctx.audioWorklet) return false;
  if (workletReady.has(ctx)) return true;
  const url = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'application/javascript' }));
  try {
    await ctx.audioWorklet.addModule(url);
    workletReady.add(ctx);
    return true;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function pickRecorderMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/ogg;codecs=opus',
    'audio/mp4',
    'audio/webm',
  ];
  for (const t of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) return t;
  }
  return '';
}

function trimEdges(samples: Float32Array, sampleRate: number, threshold = 0.008): Float32Array {
  const pad = Math.floor(sampleRate * 0.08);
  let start = 0;
  while (start < samples.length && Math.abs(samples[start]) < threshold) start++;
  let end = samples.length - 1;
  while (end > start && Math.abs(samples[end]) < threshold) end--;
  start = Math.max(0, start - pad);
  end = Math.min(samples.length, end + pad);
  return end > start ? samples.subarray(start, end) : samples;
}

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let off = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    off += 2;
  }
  return new Blob([buf], { type: 'audio/wav' });
}

async function offlinePolishBuffer(
  audioBuffer: AudioBuffer,
  preset: VoicePresetConfig,
): Promise<AudioBuffer> {
  const offline = new OfflineAudioContext(1, audioBuffer.length, audioBuffer.sampleRate);
  const hasWorklet = await loadWorklet(offline);

  const src = offline.createBufferSource();
  src.buffer = audioBuffer;

  const hp = new BiquadFilterNode(offline, { type: 'highpass', frequency: preset.hpFreq, Q: 0.7 });
  const mud = new BiquadFilterNode(offline, { type: 'peaking', frequency: 300, gain: preset.mud, Q: 1.0 });
  const pres = new BiquadFilterNode(offline, { type: 'peaking', frequency: 3200, gain: preset.presence, Q: 0.9 });
  const air = new BiquadFilterNode(offline, { type: 'highshelf', frequency: 9500, gain: preset.air });
  const comp = new DynamicsCompressorNode(offline, {
    threshold: -21, ratio: preset.ratio, attack: 0.004, release: 0.14, knee: 12,
  });
  const lim = new DynamicsCompressorNode(offline, {
    threshold: -2, ratio: 20, attack: 0.001, release: 0.05, knee: 0,
  });

  let chainEnd: AudioNode = hp;
  src.connect(hp);

  if (hasWorklet) {
    const dsp = new AudioWorkletNode(offline, 'hopomo-voice-msg-dsp', {
      channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1],
    });
    dsp.port.postMessage({
      floor: preset.floor, gate: preset.gate, deess: preset.deess,
      target: preset.target, noiseAlpha: preset.noiseAlpha,
    });
    hp.connect(dsp);
    dsp.connect(mud);
  } else {
    hp.connect(mud);
  }

  mud.connect(pres);
  pres.connect(air);
  air.connect(comp);
  comp.connect(lim);
  lim.connect(offline.destination);
  chainEnd = lim;
  void chainEnd;

  src.start(0);
  return offline.startRendering();
}

export async function startVoiceMessageRecorder(
  initialPreset: VoicePresetName = 'studio',
): Promise<VoiceRecorderSession> {
  const mic = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: { ideal: 1 }, echoCancellation: true, noiseSuppression: false, autoGainControl: false },
  });

  let currentPreset = initialPreset;
  let cfg = { ...VOICE_PRESETS[initialPreset] };
  let muted = false;

  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  const ctx = new AudioCtx({ latencyHint: 'interactive' });
  await ctx.resume();
  const hasWorklet = await loadWorklet(ctx);

  const src = ctx.createMediaStreamSource(mic);
  const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: cfg.hpFreq, Q: 0.7 });
  const mud = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 300, gain: cfg.mud, Q: 1.0 });
  const pres = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 3200, gain: cfg.presence, Q: 0.9 });
  const air = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 9500, gain: cfg.air });
  const comp = new DynamicsCompressorNode(ctx, {
    threshold: -21, ratio: cfg.ratio, attack: 0.004, release: 0.14, knee: 12,
  });
  const lim = new DynamicsCompressorNode(ctx, {
    threshold: -2, ratio: 20, attack: 0.001, release: 0.05, knee: 0,
  });

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  const meterArr = new Uint8Array(analyser.frequencyBinCount);

  const dest = ctx.createMediaStreamDestination();
  let dspNode: AudioWorkletNode | null = null;

  src.connect(hp);
  if (hasWorklet) {
    dspNode = new AudioWorkletNode(ctx, 'hopomo-voice-msg-dsp', {
      channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1],
    });
    dspNode.port.postMessage({
      floor: cfg.floor, gate: cfg.gate, deess: cfg.deess,
      target: cfg.target, noiseAlpha: cfg.noiseAlpha,
    });
    hp.connect(dspNode);
    dspNode.connect(mud);
  } else {
    hp.connect(mud);
  }
  mud.connect(pres);
  pres.connect(air);
  air.connect(comp);
  comp.connect(lim);
  lim.connect(analyser);
  lim.connect(dest);

  const mimeType = pickRecorderMimeType();
  const recorder = new MediaRecorder(dest.stream, mimeType ? { mimeType } : undefined);
  const chunks: BlobPart[] = [];
  const startedAt = performance.now();

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  recorder.start(100);

  const applyPreset = () => {
    hp.frequency.setTargetAtTime(cfg.hpFreq, ctx.currentTime, 0.02);
    mud.gain.setTargetAtTime(cfg.mud, ctx.currentTime, 0.02);
    pres.gain.setTargetAtTime(cfg.presence, ctx.currentTime, 0.02);
    air.gain.setTargetAtTime(cfg.air, ctx.currentTime, 0.02);
    comp.ratio.setTargetAtTime(cfg.ratio, ctx.currentTime, 0.02);
    dspNode?.port.postMessage({
      floor: cfg.floor, gate: cfg.gate, deess: cfg.deess,
      target: cfg.target, noiseAlpha: cfg.noiseAlpha,
    });
  };

  const cleanup = async () => {
    mic.getTracks().forEach((t) => t.stop());
    dest.stream.getTracks().forEach((t) => t.stop());
    if (ctx.state !== 'closed') await ctx.close();
  };

  return {
    get preset() { return currentPreset; },
    setPreset(name: VoicePresetName) {
      currentPreset = name;
      cfg = { ...VOICE_PRESETS[name] };
      applyPreset();
    },
    setMuted(v: boolean) {
      muted = v;
      mic.getAudioTracks().forEach((t) => (t.enabled = !v));
      dspNode?.port.postMessage({ muted: v });
    },
    isMuted: () => muted,
    getLevel() {
      if (muted) return 0;
      analyser.getByteTimeDomainData(meterArr);
      let sum = 0;
      for (let i = 0; i < meterArr.length; i++) {
        const v = (meterArr[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / meterArr.length) * 3.5);
    },
    async cancel() {
      if (recorder.state !== 'inactive') recorder.stop();
      await cleanup();
    },
    async finish(opts = {}) {
      const { fastOfflinePass = false, trimSilence = true } = opts;
      const rawBlob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }));
        if (recorder.state !== 'inactive') recorder.stop();
        else resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }));
      });

      const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
      await cleanup();

      // Default: zero-wait (rawBlob already enhanced live)
      if (!fastOfflinePass && !trimSilence) {
        return { blob: rawBlob, mimeType: rawBlob.type, durationMs, url: URL.createObjectURL(rawBlob) };
      }

      try {
        const decodeCtx = new AudioCtx();
        const decoded = await decodeCtx.decodeAudioData(await rawBlob.arrayBuffer());
        await decodeCtx.close();

        const polished = fastOfflinePass ? await offlinePolishBuffer(decoded, cfg) : decoded;
        const ch0 = polished.getChannelData(0);
        const finalSamples = trimSilence ? trimEdges(ch0, polished.sampleRate) : ch0;
        const wavBlob = encodeWav(finalSamples, polished.sampleRate);

        return {
          blob: wavBlob,
          mimeType: wavBlob.type,
          durationMs: Math.round((finalSamples.length / polished.sampleRate) * 1000),
          url: URL.createObjectURL(wavBlob),
        };
      } catch {
        // Fallback so user never loses a voice message
        return { blob: rawBlob, mimeType: rawBlob.type, durationMs, url: URL.createObjectURL(rawBlob) };
      }
    },
  };
}