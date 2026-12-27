export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, dur = 0.12, type = 'sine', gainPeak = 0.08, delay = 0, freqEnd = null) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playBuild() {
    this._tone(160, 0.14, 'triangle', 0.12, 0, 95);
    this._tone(330, 0.12, 'sine', 0.07, 0.05, 440);
    this._tone(523.25, 0.18, 'triangle', 0.06, 0.11);
  }

  playUpgrade() {
    this._tone(440, 0.12, 'triangle', 0.07, 0);
    this._tone(554.37, 0.12, 'triangle', 0.07, 0.07);
    this._tone(659.25, 0.22, 'sine', 0.08, 0.14);
  }

  playCash() {
    this._tone(880, 0.08, 'sine', 0.05, 0);
    this._tone(1318.5, 0.12, 'sine', 0.045, 0.04);
  }

  playSynergy() {
    this._tone(523.25, 0.2, 'sine', 0.06, 0);
    this._tone(659.25, 0.2, 'sine', 0.06, 0.06);
    this._tone(783.99, 0.24, 'triangle', 0.06, 0.12);
    this._tone(1046.5, 0.3, 'sine', 0.05, 0.18);
  }

  playVip() {
    this._tone(587.33, 0.12, 'triangle', 0.08, 0);
    this._tone(783.99, 0.12, 'triangle', 0.08, 0.06);
    this._tone(1174.66, 0.28, 'sine', 0.09, 0.12);
  }

  playEvent() {
    this._tone(392, 0.16, 'triangle', 0.07, 0);
    this._tone(493.88, 0.22, 'triangle', 0.07, 0.09);
  }

  playStarUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this._tone(n, 0.32, 'triangle', 0.08, i * 0.08));
  }

  playDemolish() {
    this._tone(210, 0.18, 'sawtooth', 0.06, 0, 70);
    this._tone(120, 0.24, 'triangle', 0.08, 0.06, 48);
  }

  playOverdrive() {
    this._tone(330, 0.14, 'sawtooth', 0.055, 0, 440);
    this._tone(440, 0.16, 'triangle', 0.075, 0.07, 659.25);
    this._tone(659.25, 0.28, 'sine', 0.09, 0.15, 987.77);
  }

  playContract() {
    this._tone(587.33, 0.12, 'triangle', 0.08, 0);
    this._tone(880, 0.14, 'triangle', 0.08, 0.07);
    this._tone(1174.66, 0.26, 'sine', 0.08, 0.14);
  }

  playSwap() {
    this._tone(240, 0.07, 'triangle', 0.06, 0, 360);
    this._tone(360, 0.08, 'sine', 0.05, 0.05, 280);
  }
}
