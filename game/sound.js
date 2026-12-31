/* Dino Story Garden — original, offline synthesized sound effects.
 * Audio is created/resumed only by unlock(), called from a player gesture.
 * No microphone, downloads, prerecorded speech, or background music.
 */
(function (global) {
  'use strict';

  class DinoSound {
    constructor() {
      this.context = null;
      this.master = null;
      this.limiter = null;
      this.muted = false;
      this.volume = 0.65;
      this.voices = new Set();
      this.noiseBuffer = null;
      this.unavailable = false;
      this.cueTimes = Object.create(null);
    }

    async unlock() {
      if (this.unavailable) return false;
      try {
        if (!this.context) {
          const AudioContext = global.AudioContext || global.webkitAudioContext;
          if (!AudioContext) {
            this.unavailable = true;
            return false;
          }
          this.context = new AudioContext();
          this.master = this.context.createGain();
          this.master.gain.value = this.muted ? 0 : this.volume * 0.20;
          this.limiter = this.context.createDynamicsCompressor();
          this.limiter.threshold.value = -8;
          this.limiter.knee.value = 2;
          this.limiter.ratio.value = 20;
          this.limiter.attack.value = 0.002;
          this.limiter.release.value = 0.10;
          this.limiter.connect(this.master);
          this.master.connect(this.context.destination);
          const length = Math.ceil(this.context.sampleRate * 0.22);
          this.noiseBuffer = this.context.createBuffer(1, length, this.context.sampleRate);
          const data = this.noiseBuffer.getChannelData(0);
          for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
        }
        if (this.context.state === 'suspended') await this.context.resume();
        return this.context.state === 'running';
      } catch (_) {
        // Unsupported or denied audio must never prevent a child from playing.
        return false;
      }
    }

    setMuted(value) {
      this.muted = Boolean(value);
      this.updateMaster();
      if (this.muted) this.stop();
    }

    setVolume(value) {
      const next = Number(value);
      if (Number.isFinite(next)) this.volume = Math.max(0, Math.min(1, next));
      this.updateMaster();
    }

    updateMaster() {
      if (!this.context || !this.master) return;
      const now = this.context.currentTime;
      const gain = this.master.gain;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.20, now, 0.008);
    }

    canPlay() {
      return !this.muted && this.volume > 0 && this.context && this.context.state === 'running';
    }

    cue(name, minimumGap) {
      if (!this.canPlay()) return false;
      const now = this.context.currentTime;
      const previous = this.cueTimes[name];
      if (previous !== undefined && now - previous < minimumGap) return false;
      this.cueTimes[name] = now;
      return true;
    }

    track(source, envelope, extraNodes) {
      // Bound even a very enthusiastic burst of tapping.
      if (this.voices.size >= 40) this.endVoice(this.voices.values().next().value);
      const voice = { source, envelope, extraNodes: extraNodes || [] };
      this.voices.add(voice);
      source.onended = () => {
        this.voices.delete(voice);
        try { source.disconnect(); } catch (_) { /* already disconnected */ }
        try { envelope.disconnect(); } catch (_) { /* already disconnected */ }
        voice.extraNodes.forEach(node => { try { node.disconnect(); } catch (_) { /* noop */ } });
      };
      return voice;
    }

    endVoice(voice) {
      if (!voice || !this.context) return;
      // Retire it immediately from the live/queued pool. Its short fade and
      // onended cleanup still run, without letting a synchronous burst exceed
      // the pool limit while waiting for Web Audio's ended events.
      this.voices.delete(voice);
      const now = this.context.currentTime;
      try {
        const gain = voice.envelope.gain;
        if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now);
        else {
          gain.cancelScheduledValues(now);
          gain.setValueAtTime(Math.max(0.0001, gain.value), now);
        }
        gain.linearRampToValueAtTime(0, now + 0.018);
        voice.source.stop(now + 0.02);
      } catch (_) { /* a finished voice requires no cleanup */ }
    }

    tone(frequency, when, duration, amplitude, type, endFrequency) {
      if (!this.canPlay()) return;
      const oscillator = this.context.createOscillator();
      const envelope = this.context.createGain();
      oscillator.type = type || 'sine';
      oscillator.frequency.setValueAtTime(frequency, when);
      if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, when + duration * 0.72);
      envelope.gain.setValueAtTime(0, when);
      envelope.gain.linearRampToValueAtTime(amplitude, when + 0.006);
      envelope.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      envelope.gain.setValueAtTime(0, when + duration + 0.008);
      oscillator.connect(envelope);
      envelope.connect(this.limiter);
      this.track(oscillator, envelope);
      oscillator.start(when);
      oscillator.stop(when + duration + 0.015);
    }

    pluck(frequency, when, amplitude, duration) {
      this.tone(frequency, when, duration, amplitude, 'sine');
      this.tone(frequency * 2, when, duration * 0.42, amplitude * 0.19, 'sine');
      this.tone(frequency * 3, when, duration * 0.21, amplitude * 0.055, 'sine');
    }

    swish(when, duration, amplitude, startFrequency, endFrequency) {
      if (!this.canPlay()) return;
      const source = this.context.createBufferSource();
      source.buffer = this.noiseBuffer;
      const filter = this.context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.8;
      filter.frequency.setValueAtTime(startFrequency, when);
      filter.frequency.exponentialRampToValueAtTime(endFrequency, when + duration);
      const envelope = this.context.createGain();
      envelope.gain.setValueAtTime(0, when);
      envelope.gain.linearRampToValueAtTime(amplitude, when + 0.013);
      envelope.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      source.connect(filter);
      filter.connect(envelope);
      envelope.connect(this.limiter);
      this.track(source, envelope, [filter]);
      source.start(when);
      source.stop(when + duration + 0.012);
    }

    shoot() {
      if (!this.canPlay()) return;
      const now = this.context.currentTime;
      this.swish(now, 0.105, 0.23, 450, 1800);
      this.tone(290, now, 0.08, 0.16, 'sine', 520);
    }

    hit(combo = 1) {
      if (!this.canPlay()) return;
      const index = Math.max(0, Math.min(7, Math.floor(Number(combo) || 1) - 1));
      const scale = [0, 2, 4, 7, 9, 12, 14, 16];
      const frequency = 392 * Math.pow(2, scale[index] / 12);
      const now = this.context.currentTime;
      this.pluck(frequency, now, 0.57, 0.23);
      this.tone(145, now, 0.065, 0.18, 'sine', 80);
    }

    // Call after a successful hit with the current CONSECUTIVE hit count.
    // Only 3, 6, 9, ... earn the accent; ordinary hits keep their simple pluck.
    // The UI owns streak resets, so this never changes game difficulty or score.
    streak(combo = 0) {
      const count = Math.floor(Number(combo));
      if (!Number.isFinite(count) || count < 3 || count % 3 !== 0) return false;
      if (!this.cue('streak', 0.38)) return false;
      const tier = Math.min(2, Math.floor(count / 3) - 1);
      const frequency = [493.88, 587.33, 659.25][tier];
      const now = this.context.currentTime + 0.035;
      // Two rounded, rising marimba notes: brighter, rather than louder.
      this.pluck(frequency, now, 0.25, 0.19);
      this.pluck(frequency * 1.5, now + 0.065, 0.24, 0.29);
      this.tone(frequency / 2, now, 0.22, 0.11, 'triangle');
      return true;
    }

    // Play once when a round first reaches its final two hits.
    nearWin() {
      if (!this.cue('nearWin', 1.1)) return false;
      const now = this.context.currentTime + 0.035;
      [587.33, 783.99, 987.77].forEach((frequency, index) => {
        this.pluck(frequency, now + index * 0.065, 0.22 - index * 0.015, 0.24);
      });
      return true;
    }

    // A collected star or other optional visual reward; not narration.
    bonus() {
      if (!this.cue('bonus', 0.28)) return false;
      const now = this.context.currentTime;
      this.tone(392, now, 0.095, 0.22, 'sine', 523.25);
      this.pluck(783.99, now + 0.055, 0.27, 0.26);
      this.tone(1046.5, now + 0.115, 0.22, 0.12, 'sine');
      return true;
    }

    miss() {
      if (!this.canPlay()) return;
      const now = this.context.currentTime;
      // A playful bounce, without a buzzer or startling failure sound.
      this.tone(245, now, 0.20, 0.37, 'sine', 130);
      this.tone(165, now + 0.07, 0.17, 0.14, 'sine', 220);
    }

    win() {
      if (!this.cue('win', 0.65)) return;
      const now = this.context.currentTime;
      // A soft landing and resolving chord make the last hit feel conclusive.
      // This fits before the existing dance riff begins at +0.42 seconds.
      this.tone(130.81, now, 0.25, 0.27, 'sine');
      this.tone(196, now + 0.095, 0.24, 0.14, 'triangle');
      [523.25, 659.25, 783.99, 1046.50].forEach((frequency, index) => {
        this.pluck(frequency, now + index * 0.095, index === 3 ? 0.46 : 0.37, 0.40);
      });
      this.tone(659.25, now + 0.29, 0.35, 0.16, 'sine');
      this.tone(783.99, now + 0.29, 0.35, 0.14, 'sine');
    }

    click() {
      if (!this.canPlay()) return;
      this.pluck(740, this.context.currentTime, 0.23, 0.095);
    }

    party(dance = 0) {
      if (!this.canPlay()) return;
      const now = this.context.currentTime + 0.42;
      const riffs = [[392,523,659,523],[440,659,587,880],[523,784,659,1047],[349,523,698,523],[587,740,880,740]];
      const riff = riffs[Math.abs(Math.floor(Number(dance) || 0)) % riffs.length];
      // A short bouncy dance riff, with soft kick drums on the same beat.
      for (let beat=0;beat<8;beat++) {
        const at=now+beat*.28;
        this.tone(riff[beat%4],at,.17,.30,'triangle');
        this.tone(beat%2?135:100,at,.10,.22,'sine',55);
      }
    }

    // Procedural effects share the Garden limiter, mute and pause teardown.
    // Keep a fast held toss from queuing a stack of identical voices.
    toss() {
      if(!this.cue('toss',.09)) return;
      const t=this.context.currentTime;
      this.swish(t,.105,.065,520,1700);
      this.tone(182,t,.13,.26,'sine',590);
    }
    munch(index=0) {
      if(!this.cue('munch',.055)) return;
      const t=this.context.currentTime, f=210+Math.abs(index|0)%8*21;
      this.swish(t,.054,.085,3400,770);
      this.tone(f*1.35,t,.085,.23,'triangle',f*.62);
      this.swish(t+.083,.073,.08,1850,390);
      this.tone(f,t+.091,.12,.26,'sine',f*.7);
    }
    dino(index=0) {
      if(!this.cue('call',.21)) return;
      const t=this.context.currentTime, i=Math.abs(index|0)%8;
      // Small, rounded chirrups with individual range, contour and rhythm.
      const low=[169,201,232,139,382,181,326,438][i];
      const high=low*[1.38,1.8,1.56,1.42,2,1.2,1.5,1.68][i];
      for(let j=0;j<2+(i%3===1);j++){
        const at=t+j*(.122+.012*(i%4));
        this.tone(j%2?high:low,at,.13,.17,'sine',j%2?low:high);
        this.tone(low*2.02,at,.083,.053,'triangle',high*2);
      }
    }
    parade() {
      if(!this.cue('parade',.9)) return;
      const t=this.context.currentTime;
      for(let j=0;j<6;j++){
        const at=t+j*.044;
        this.tone(320+65*j,at,.116,.125,'sine',680+j*140);
        this.swish(at,.062,.035,1550,420);
      }
    }

    page() {
      if (!this.canPlay()) return;
      const now = this.context.currentTime;
      this.swish(now, 0.17, 0.12, 1100, 350);
      this.pluck(587.33, now + 0.04, 0.16, 0.20);
    }

    stop() {
      // Cancel current and scheduled notes, but keep the context for the next
      // gesture. This method never creates, resumes, or autoplays audio.
      Array.from(this.voices).forEach(voice => this.endVoice(voice));
      this.cueTimes = Object.create(null);
    }
  }

  global.DinoSound = DinoSound;
})(globalThis);
