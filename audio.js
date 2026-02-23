// ====== Web Audio API Sound Engine ======
const Audio = {
    ctx: null,
    init() { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); },
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },

    _tone(freq, dur, type = 'sine', vol = 0.08) {
        if (!this.ctx) return;
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(vol, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
        o.connect(g); g.connect(this.ctx.destination);
        o.start(); o.stop(this.ctx.currentTime + dur);
    },

    _noise(dur, vol = 0.15) {
        if (!this.ctx) return;
        const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(vol, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
        src.connect(g); g.connect(this.ctx.destination);
        src.start();
    },

    playEngine() {
        this._tone(55, 0.15, 'sawtooth', 0.02);
    },

    playCorrect() {
        const t = this.ctx.currentTime;
        [523, 659, 784, 1047].forEach((f, i) => {
            setTimeout(() => this._tone(f, 0.3, 'sine', 0.06), i * 80);
        });
        // Clap sound (noise bursts)
        for (let i = 0; i < 6; i++) {
            setTimeout(() => this._noise(0.05, 0.1), 200 + i * 100);
        }
    },

    playCoin() {
        this._tone(1200, 0.08, 'sine', 0.05);
        setTimeout(() => this._tone(1600, 0.12, 'sine', 0.05), 60);
    },

    playWrong() {
        // Explosion: low rumble + noise
        this._tone(60, 0.6, 'sawtooth', 0.15);
        this._tone(40, 0.8, 'square', 0.1);
        this._noise(0.5, 0.25);
    },

    playVictory() {
        // Fanfare + crowd roar
        const notes = [523, 659, 784, 1047, 784, 1047, 1319];
        notes.forEach((f, i) => {
            setTimeout(() => this._tone(f, 0.4, 'sine', 0.07), i * 150);
        });
        // Crowd noise
        for (let i = 0; i < 15; i++) {
            setTimeout(() => this._noise(0.08, 0.06), 500 + i * 80);
        }
        setTimeout(() => {
            [1047, 1319, 1568].forEach((f, i) => {
                setTimeout(() => this._tone(f, 0.6, 'triangle', 0.06), i * 120);
            });
        }, 1500);
    },

    playGameOver() {
        [392, 349, 330, 262].forEach((f, i) => {
            setTimeout(() => this._tone(f, 0.5, 'sine', 0.07), i * 300);
        });
    },

    playLaneSwitch() {
        this._tone(800, 0.05, 'sine', 0.03);
    },

    playCountdown() {
        this._tone(440, 0.15, 'square', 0.04);
    },

    playGo() {
        this._tone(880, 0.3, 'sine', 0.06);
        setTimeout(() => this._tone(1760, 0.3, 'sine', 0.06), 100);
    }
};
