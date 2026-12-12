let AudioCtx: typeof AudioContext | null = null;
try {
  AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
} catch {
  AudioCtx = null;
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private bgmMode: 'hub' | 'dungeon' | 'boss' | null = null;
  private bgmTimer: number | null = null;
  private bgmOscs: OscillatorNode[] = [];
  private bgmStep = 0;

  unlock(): AudioContext | null {
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.35;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain) {
      this.masterGain.gain.value = muted ? 0 : 0.35;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    gainAmt: number,
    delay = 0
  ): void {
    const ctx = this.unlock();
    if (!ctx || this.muted) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
    osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + delay + dur);

    gain.gain.setValueAtTime(gainAmt, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + dur);

    osc.connect(gain);
    gain.connect(this.masterGain!);

    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + dur);
  }

  private noiseBurst(dur: number, filterFreq: number, gainAmt: number): void {
    const ctx = this.unlock();
    if (!ctx || this.muted) return;

    const bufferSize = ctx.sampleRate * dur;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);

    noise.start(ctx.currentTime);
    noise.stop(ctx.currentTime + dur);
  }

  playSword(): void {
    this.tone(360, 110, 0.11, 'sawtooth', 0.18);
    this.noiseBurst(0.12, 1200, 0.12);
  }

  playShield(): void {
    this.tone(110, 55, 0.14, 'triangle', 0.16);
    this.tone(520, 390, 0.16, 'sine', 0.1);
  }

  playFireball(): void {
    this.noiseBurst(0.25, 400, 0.14);
    this.tone(180, 70, 0.24, 'sawtooth', 0.15);
  }

  playFrost(): void {
    this.tone(980, 1320, 0.22, 'sine', 0.12);
    this.tone(1480, 1760, 0.22, 'triangle', 0.09);
  }

  playArrow(): void {
    this.tone(720, 240, 0.09, 'triangle', 0.14);
  }

  playEvade(): void {
    const ctx = this.unlock();
    if (!ctx || this.muted) return;

    const bufferSize = ctx.sampleRate * 0.14;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.04));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const hpFilter = ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.value = 1800;
    hpFilter.Q.value = 1.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);

    noise.connect(hpFilter);
    hpFilter.connect(gain);
    gain.connect(this.masterGain!);

    noise.start(ctx.currentTime);
    noise.stop(ctx.currentTime + 0.14);

    this.tone(280, 560, 0.07, 'sine', 0.08);
    setTimeout(() => this.tone(560, 180, 0.07, 'sine', 0.08), 70);
  }

  playHit(crit = false): void {
    this.tone(150, 60, 0.09, 'triangle', 0.18);
    if (crit) {
      this.tone(880, 1320, 0.14, 'sine', 0.12);
    }
  }

  playFootstep(): void {
    this.tone(95, 65, 0.035, 'sine', 0.06);
  }

  playLoot(): void {
    this.tone(660, 660, 0.1, 'sine', 0.14);
    setTimeout(() => this.tone(880, 880, 0.1, 'sine', 0.14), 110);
  }

  playIgnite(): void {
    this.tone(120, 440, 0.35, 'sawtooth', 0.16);
    this.noiseBurst(0.35, 600, 0.1);
  }

  playLevelUp(): void {
    this.tone(220, 220, 0.15, 'sine', 0.12);
    setTimeout(() => this.tone(330, 330, 0.15, 'sine', 0.12), 150);
    setTimeout(() => this.tone(440, 440, 0.15, 'sine', 0.12), 300);
    setTimeout(() => this.tone(523.25, 523.25, 0.2, 'triangle', 0.1), 450);
  }

  startBgm(mode: 'hub' | 'dungeon' | 'boss'): void {
    if (this.bgmMode === mode) return;
    this.stopBgm();

    const ctx = this.unlock();
    if (!ctx || this.muted) return;

    this.bgmMode = mode;
    this.bgmStep = 0;

    const baseGain = 0.045;
    let droneFreqs: number[] = [];

    switch (mode) {
      case 'hub':
        droneFreqs = [110, 164.81];
        break;
      case 'dungeon':
        droneFreqs = [73.42, 87.31, 110];
        break;
      case 'boss':
        droneFreqs = [65.41, 77.78, 98];
        break;
    }

    droneFreqs.forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = baseGain / droneFreqs.length;
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(ctx.currentTime);
      this.bgmOscs.push(osc);
    });

    const pulse = () => {
      if (!this.ctx || this.muted || this.bgmMode !== mode) return;
      const time = this.ctx.currentTime;
      let noteFreqs: number[] = [];

      switch (mode) {
        case 'hub':
          noteFreqs = this.bgmStep % 2 === 0 ? [110, 164.81] : [146.83, 220];
          break;
        case 'dungeon':
          noteFreqs = [[73.42, 87.31, 110, 146.83][this.bgmStep % 4]];
          break;
        case 'boss':
          noteFreqs = [[65.41, 77.78, 98, 130.81][this.bgmStep % 4]];
          break;
      }

      noteFreqs.forEach((freq) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = mode === 'boss' ? 'square' : 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.015, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 1.2);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(time);
        osc.stop(time + 1.2);
      });

      this.bgmStep++;
    };

    pulse();
    this.bgmTimer = window.setInterval(pulse, mode === 'boss' ? 800 : 1600);
  }

  stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.bgmOscs.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {}
    });
    this.bgmOscs = [];
    this.bgmMode = null;
    this.bgmStep = 0;
  }
}

export const soundFX = new AudioEngine();