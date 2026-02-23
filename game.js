// ====== History Road Adventure — Game Engine ======
const TOTAL_Q = 40, TOTAL_LIVES = 5, LANES = 4;
const WALL_COLORS = ['#ff4757', '#3742fa', '#2ed573', '#ffa502'];
const WALL_LABELS = ['ก', 'ข', 'ค', 'ง'];

// ---- Particle class ----
class Particle {
    constructor(x, y, vx, vy, color, life, size) {
        this.x = x; this.y = y; this.vx = vx; this.vy = vy;
        this.color = color; this.life = life; this.maxLife = life; this.size = size;
        this.gravity = 0.15;
    }
    update() {
        this.x += this.vx; this.y += this.vy;
        this.vy += this.gravity;
        this.life--;
    }
    draw(ctx) {
        const a = this.life / this.maxLife;
        ctx.globalAlpha = a;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size * a, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
    get dead() { return this.life <= 0; }
}

// ---- Coin Particle (flies to jar) ----
class CoinParticle {
    constructor(x, y, targetX, targetY, delay) {
        this.sx = x; this.sy = y; this.x = x; this.y = y;
        this.tx = targetX; this.ty = targetY;
        this.delay = delay; this.t = 0; this.dur = 60 + Math.random() * 30;
        this.done = false; this.angle = 0;
    }
    update() {
        if (this.delay > 0) { this.delay--; return; }
        this.t++;
        const p = Math.min(1, this.t / this.dur);
        const ep = 1 - Math.pow(1 - p, 3); // ease out cubic
        this.x = this.sx + (this.tx - this.sx) * ep;
        this.y = this.sy + (this.ty - this.sy) * ep - Math.sin(p * Math.PI) * 100;
        this.angle += 0.2;
        if (p >= 1) this.done = true;
    }
    draw(ctx) {
        if (this.delay > 0) return;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        // Gold coin
        const r = 12;
        ctx.fillStyle = '#ffd700';
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffec3d';
        ctx.beginPath(); ctx.arc(-2, -2, r * 0.7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b8860b';
        ctx.font = 'bold 12px Outfit';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1);
        ctx.restore();
    }
}

// ---- Main Game ----
const G = {
    canvas: null, ctx: null,
    W: 0, H: 0,
    state: 'TITLE', // TITLE, COUNTDOWN, DRIVING, APPROACHING, COLLISION, RESULT, GAMEOVER, VICTORY
    playerName: '',
    lives: TOTAL_LIVES, coins: 0, qIdx: 0,
    currentLane: 1, targetLane: 1, laneX: 0,
    questions: [],
    // Road
    scroll: 0, scrollSpeed: 0, curvePhase: 0,
    // Wall approach
    wallDist: 1, wallSpeed: 0,
    // Particles
    particles: [], coinParticles: [],
    // Screen fx
    shakeX: 0, shakeY: 0, shakeAmt: 0,
    flash: 0, flashColor: '#fff',
    // Timing
    timer: 0, subState: '',
    // Stars (background)
    clouds: [],
    trees: [],
    // Countdown
    countNum: 3,
    // Result display
    resultCorrect: false, resultCoins: 0,
    // Engine sound timer
    engineTimer: 0,

    init() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.resize();
        window.addEventListener('resize', () => this.resize());

        // Generate clouds
        for (let i = 0; i < 8; i++) {
            this.clouds.push({ x: Math.random() * 2000 - 500, y: 30 + Math.random() * 120, w: 80 + Math.random() * 150, speed: 0.2 + Math.random() * 0.3 });
        }

        // Keyboard
        this.keys = {};
        window.addEventListener('keydown', e => {
            this.keys[e.key] = true;
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
            Audio.resume();
        });
        window.addEventListener('keyup', e => { this.keys[e.key] = false; });

        // D-pad
        document.querySelectorAll('.dpad-btn').forEach(btn => {
            const dir = btn.dataset.dir;
            // For left/right: one-shot tap. For up/down: hold to move.
            const onDown = (e) => {
                e.preventDefault(); Audio.resume();
                if (dir === 'left' || dir === 'right') {
                    this.handleDir(dir);
                } else {
                    // Simulate holding arrow key
                    this.keys['Arrow' + dir.charAt(0).toUpperCase() + dir.slice(1)] = true;
                }
            };
            const onUp = (e) => {
                e.preventDefault();
                if (dir === 'up' || dir === 'down') {
                    this.keys['Arrow' + dir.charAt(0).toUpperCase() + dir.slice(1)] = false;
                }
            };
            btn.addEventListener('touchstart', onDown, { passive: false });
            btn.addEventListener('mousedown', onDown);
            btn.addEventListener('touchend', onUp);
            btn.addEventListener('touchcancel', onUp);
            btn.addEventListener('mouseup', onUp);
            btn.addEventListener('mouseleave', onUp);
        });

        // Start button
        document.getElementById('startBtn').addEventListener('click', () => this.startGame());
        document.getElementById('playerNameInput').addEventListener('keydown', e => {
            if (e.key === 'Enter') this.startGame();
        });
        // Restart buttons
        document.getElementById('restartBtn').addEventListener('click', () => location.reload());
        document.getElementById('restartBtn2').addEventListener('click', () => location.reload());

        this.loop(0);
    },

    resize() {
        this.W = this.canvas.width = window.innerWidth;
        this.H = this.canvas.height = window.innerHeight;
    },

    handleDir(dir) {
        if (this.state !== 'APPROACHING' && this.state !== 'DRIVING') return;
        if (dir === 'left' && this.targetLane > 0) { this.targetLane--; Audio.playLaneSwitch(); }
        if (dir === 'right' && this.targetLane < 3) { this.targetLane++; Audio.playLaneSwitch(); }
    },

    startGame() {
        const name = document.getElementById('playerNameInput').value.trim();
        if (!name) { document.getElementById('playerNameInput').focus(); return; }
        this.playerName = name;
        Audio.init();

        // Select 40 random questions
        const shuffled = [...quizData].sort(() => Math.random() - 0.5);
        this.questions = shuffled.slice(0, TOTAL_Q);

        this.lives = TOTAL_LIVES;
        this.coins = 0;
        this.qIdx = 0;
        this.targetLane = 1;
        this.currentLane = 1;
        this.laneX = 1;

        document.getElementById('titleScreen').style.display = 'none';
        document.getElementById('hud').style.display = 'flex';
        document.getElementById('dpad').style.display = 'grid';

        this.updateHUD();
        this.state = 'COUNTDOWN';
        this.countNum = 3;
        this.timer = 0;
    },

    updateHUD() {
        // Hearts
        let h = '';
        for (let i = 0; i < TOTAL_LIVES; i++) {
            h += i < this.lives
                ? '<span class="heart alive">❤️</span>'
                : '<span class="heart dead">🖤</span>';
        }
        document.getElementById('hearts').innerHTML = h;
        // Coins
        document.getElementById('coinCount').textContent = this.coins;
        // Progress
        document.getElementById('qProgress').textContent = `${this.qIdx}/${TOTAL_Q}`;
    },

    showQuestion() {
        const q = this.questions[this.qIdx];
        const panel = document.getElementById('questionPanel');
        document.getElementById('qText').textContent = q.q;
        const cards = document.getElementById('answerCards');
        cards.innerHTML = '';
        q.a.forEach((ans, i) => {
            const d = document.createElement('div');
            d.className = 'answer-card';
            d.style.borderColor = WALL_COLORS[i];
            d.style.background = WALL_COLORS[i] + '18';
            d.innerHTML = `<span class="ans-label" style="background:${WALL_COLORS[i]}">${WALL_LABELS[i]}</span><span class="ans-text">${ans}</span>`;
            cards.appendChild(d);
        });
        panel.style.display = 'flex';
    },

    hideQuestion() {
        document.getElementById('questionPanel').style.display = 'none';
    },

    // ---- Game loop ----
    loop(ts) {
        const dt = 1; // Fixed step
        this.update(dt);
        this.render();
        requestAnimationFrame(t => this.loop(t));
    },

    update(dt) {
        // Shake decay
        this.shakeAmt *= 0.9;
        if (this.shakeAmt < 0.5) this.shakeAmt = 0;
        this.shakeX = (Math.random() - 0.5) * this.shakeAmt;
        this.shakeY = (Math.random() - 0.5) * this.shakeAmt;
        // Flash decay
        if (this.flash > 0) this.flash -= 0.05;
        // Clouds
        this.clouds.forEach(c => { c.x += c.speed; if (c.x > this.W + 200) c.x = -c.w - 100; });
        // Smooth lane (slower for smoother feel)
        this.laneX += (this.targetLane - this.laneX) * 0.05;
        // Particles
        this.particles = this.particles.filter(p => { p.update(); return !p.dead; });
        this.coinParticles = this.coinParticles.filter(p => {
            p.update();
            if (p.done) Audio.playCoin();
            return !p.done;
        });

        // Key input
        this.goForward = false;
        this.goBackward = false;
        if (this.state === 'APPROACHING' || this.state === 'DRIVING') {
            if (this.keys['ArrowLeft']) { if (this.targetLane > 0) { this.targetLane--; Audio.playLaneSwitch(); } this.keys['ArrowLeft'] = false; }
            if (this.keys['ArrowRight']) { if (this.targetLane < 3) { this.targetLane++; Audio.playLaneSwitch(); } this.keys['ArrowRight'] = false; }
            if (this.keys['ArrowUp']) this.goForward = true;
            if (this.keys['ArrowDown']) this.goBackward = true;
        }

        switch (this.state) {
            case 'COUNTDOWN':
                this.timer++;
                if (this.timer % 60 === 0) {
                    this.countNum--;
                    if (this.countNum > 0) Audio.playCountdown();
                    if (this.countNum <= 0) {
                        Audio.playGo();
                        this.state = 'DRIVING';
                        this.timer = 0;
                        this.scrollSpeed = 4;
                    }
                }
                break;

            case 'DRIVING':
                this.scroll += this.scrollSpeed;
                this.curvePhase += 0.008;
                this.timer++;
                this.engineTimer++;
                if (this.engineTimer % 10 === 0) Audio.playEngine();
                if (this.timer > 90) { // ~1.5s of driving
                    this.state = 'APPROACHING';
                    this.wallDist = 1;
                    this.wallSpeed = 0.012;
                    this.showQuestion();
                    this.timer = 0;
                }
                break;

            case 'APPROACHING':
                // Player-driven: only move forward when UP is pressed
                if (this.goForward) {
                    this.wallDist -= 0.008; // slow approach
                    this.scroll += this.scrollSpeed * 0.3;
                    this.curvePhase += 0.002;
                    this.engineTimer++;
                    if (this.engineTimer % 12 === 0) Audio.playEngine();
                }
                if (this.goBackward && this.wallDist < 1) {
                    this.wallDist = Math.min(1, this.wallDist + 0.006);
                    this.scroll -= this.scrollSpeed * 0.15;
                }
                // Collision when walls reach car
                if (this.wallDist <= 0) {
                    this.wallDist = 0;
                    this.state = 'COLLISION';
                    this.timer = 0;
                    this.checkAnswer();
                }
                break;

            case 'COLLISION':
                this.timer++;
                if (this.timer > 90) {
                    this.hideQuestion();
                    if (this.lives <= 0) {
                        this.state = 'GAMEOVER';
                        Audio.playGameOver();
                        this.showGameOver();
                    } else if (this.qIdx >= TOTAL_Q) {
                        this.state = 'VICTORY';
                        Audio.playVictory();
                        this.showVictory();
                    } else {
                        this.state = 'DRIVING';
                        this.timer = 0;
                        this.wallDist = 1;
                    }
                }
                break;
        }
    },

    checkAnswer() {
        const q = this.questions[this.qIdx];
        const chosenLane = Math.round(this.laneX);
        if (chosenLane === q.c) {
            // CORRECT!
            this.resultCorrect = true;
            const numCoins = 1 + Math.floor(Math.random() * 10);
            this.resultCoins = numCoins;
            this.coins += numCoins;
            Audio.playCorrect();
            this.flash = 1; this.flashColor = '#2ed573';
            // Spawn coin particles flying to jar
            const jarEl = document.getElementById('coinJar');
            const jarRect = jarEl.getBoundingClientRect();
            const jarX = jarRect.left + jarRect.width / 2;
            const jarY = jarRect.top + jarRect.height / 2;
            for (let i = 0; i < numCoins; i++) {
                const cx = this.W / 2 + (Math.random() - 0.5) * 200;
                const cy = this.H * 0.3 + Math.random() * 100;
                this.coinParticles.push(new CoinParticle(cx, cy, jarX, jarY, i * 8));
            }
            // Sparkle particles
            for (let i = 0; i < 30; i++) {
                this.particles.push(new Particle(
                    this.W / 2 + (Math.random() - 0.5) * 300,
                    this.H * 0.5,
                    (Math.random() - 0.5) * 8,
                    -Math.random() * 6 - 2,
                    ['#ffd700', '#ffec3d', '#fff'][Math.floor(Math.random() * 3)],
                    40 + Math.random() * 30, 3 + Math.random() * 4
                ));
            }
        } else {
            // WRONG!
            this.resultCorrect = false;
            this.resultCoins = 0;
            this.lives--;
            Audio.playWrong();
            this.shakeAmt = 20;
            this.flash = 1; this.flashColor = '#ff4757';
            // Explosion particles
            for (let i = 0; i < 50; i++) {
                this.particles.push(new Particle(
                    this.getCarScreenX(), this.H * 0.82,
                    (Math.random() - 0.5) * 12,
                    (Math.random() - 0.5) * 12 - 3,
                    ['#ff4757', '#ff6b81', '#ff9f43', '#ffd700', '#333'][Math.floor(Math.random() * 5)],
                    30 + Math.random() * 40, 4 + Math.random() * 6
                ));
            }
        }
        this.qIdx++;
        this.updateHUD();
    },

    getCarScreenX() {
        const roadW = this.W * 0.35;
        const laneW = roadW * 2 / LANES;
        const cx = this.W / 2 + Math.sin(this.curvePhase) * 60 * 0;
        return cx - roadW + (this.laneX + 0.5) * laneW;
    },

    showGameOver() {
        this.saveScore();
        document.getElementById('hud').style.display = 'none';
        document.getElementById('dpad').style.display = 'none';
        document.getElementById('questionPanel').style.display = 'none';
        const screen = document.getElementById('gameOverScreen');
        document.getElementById('goName').textContent = this.playerName;
        document.getElementById('goCoins').innerHTML = this.coins + '<small> เหรียญ</small>';
        document.getElementById('goQ').textContent = `ตอบได้ ${this.qIdx} / ${TOTAL_Q} ข้อ`;
        this.renderLeaderboard('goLeaderboard');
        screen.style.display = 'flex';
    },

    showVictory() {
        this.saveScore();
        document.getElementById('hud').style.display = 'none';
        document.getElementById('dpad').style.display = 'none';
        document.getElementById('questionPanel').style.display = 'none';
        const screen = document.getElementById('victoryScreen');
        document.getElementById('vicName').textContent = this.playerName;
        document.getElementById('vicCoins').innerHTML = this.coins + '<small> เหรียญ</small>';
        this.renderLeaderboard('vicLeaderboard');
        screen.style.display = 'flex';
        // Confetti
        for (let i = 0; i < 120; i++) {
            this.particles.push(new Particle(
                Math.random() * this.W, -20,
                (Math.random() - 0.5) * 4,
                Math.random() * 3 + 1,
                ['#ff4757', '#3742fa', '#2ed573', '#ffa502', '#ffd700', '#ff6b81', '#a55eea'][Math.floor(Math.random() * 7)],
                150 + Math.random() * 100, 3 + Math.random() * 5
            ));
        }
    },

    saveScore() {
        let lb = JSON.parse(localStorage.getItem('historyRoadLB') || '[]');
        lb.push({ name: this.playerName, coins: this.coins, date: new Date().toLocaleDateString('th-TH') });
        lb.sort((a, b) => b.coins - a.coins);
        lb = lb.slice(0, 10);
        localStorage.setItem('historyRoadLB', JSON.stringify(lb));
    },

    renderLeaderboard(elId) {
        const lb = JSON.parse(localStorage.getItem('historyRoadLB') || '[]');
        const el = document.getElementById(elId);
        if (!lb.length) { el.innerHTML = '<p style="color:#aaa">ยังไม่มีข้อมูล</p>'; return; }
        const medals = ['🥇', '🥈', '🥉', '4', '5'];
        let html = '<table class="lb-table"><tr><th>#</th><th>ชื่อ</th><th>🪙</th></tr>';
        lb.slice(0, 5).forEach((e, i) => {
            const hl = e.name === this.playerName && e.coins === this.coins ? ' class="lb-me"' : '';
            html += `<tr${hl}><td>${medals[i] || i + 1}</td><td>${e.name}</td><td>${e.coins}</td></tr>`;
        });
        html += '</table>';
        el.innerHTML = html;
    },

    // ---- Render ----
    render() {
        const ctx = this.ctx, W = this.W, H = this.H;
        ctx.save();
        ctx.translate(this.shakeX, this.shakeY);

        // Sky gradient (sunset)
        const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.45);
        skyGrad.addColorStop(0, '#0c1445');
        skyGrad.addColorStop(0.4, '#1a237e');
        skyGrad.addColorStop(0.7, '#e65100');
        skyGrad.addColorStop(1, '#ff8f00');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, W, H * 0.45);

        // Sun
        const sunX = W * 0.75, sunY = H * 0.32;
        const sunGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 80);
        sunGrad.addColorStop(0, 'rgba(255,235,59,0.8)');
        sunGrad.addColorStop(0.5, 'rgba(255,152,0,0.3)');
        sunGrad.addColorStop(1, 'rgba(255,152,0,0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(sunX - 120, sunY - 120, 240, 240);
        ctx.fillStyle = '#ffeb3b';
        ctx.beginPath(); ctx.arc(sunX, sunY, 25, 0, Math.PI * 2); ctx.fill();

        // Clouds
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        this.clouds.forEach(c => {
            ctx.beginPath();
            ctx.ellipse(c.x, c.y, c.w / 2, c.w / 4, 0, 0, Math.PI * 2);
            ctx.fill();
        });

        // Mountains
        this.renderMountains(ctx, W, H);

        // Ground (grass)
        const horizonY = H * 0.42;
        ctx.fillStyle = '#2d6a2d';
        ctx.fillRect(0, horizonY, W, H - horizonY);

        // Road
        this.renderRoad(ctx, W, H, horizonY);

        // Walls
        if (this.state === 'APPROACHING' || this.state === 'COLLISION') {
            this.renderWalls(ctx, W, H, horizonY);
        }

        // Car
        this.renderCar(ctx, W, H);

        // Result text
        if (this.state === 'COLLISION') {
            this.renderResultText(ctx, W, H);
        }

        // Countdown
        if (this.state === 'COUNTDOWN') {
            this.renderCountdown(ctx, W, H);
        }

        // Particles
        this.particles.forEach(p => p.draw(ctx));
        this.coinParticles.forEach(p => p.draw(ctx));

        // Flash overlay
        if (this.flash > 0) {
            ctx.globalAlpha = this.flash * 0.3;
            ctx.fillStyle = this.flashColor;
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = 1;
        }

        ctx.restore();
    },

    renderMountains(ctx, W, H) {
        const hY = H * 0.42;
        // Far mountains
        ctx.fillStyle = '#1a3a1a';
        ctx.beginPath(); ctx.moveTo(0, hY);
        for (let x = 0; x <= W; x += 60) {
            ctx.lineTo(x, hY - 40 - Math.sin(x * 0.008 + 1) * 30 - Math.sin(x * 0.015) * 20);
        }
        ctx.lineTo(W, hY); ctx.closePath(); ctx.fill();
        // Near mountains
        ctx.fillStyle = '#245a24';
        ctx.beginPath(); ctx.moveTo(0, hY);
        for (let x = 0; x <= W; x += 40) {
            ctx.lineTo(x, hY - 15 - Math.sin(x * 0.012 + 3) * 25);
        }
        ctx.lineTo(W, hY); ctx.closePath(); ctx.fill();
    },

    renderRoad(ctx, W, H, horizonY) {
        const numLines = Math.floor(H - horizonY);
        const curve = Math.sin(this.curvePhase) * 120;

        for (let i = 0; i < numLines; i++) {
            const y = H - i;
            const depth = i / numLines;
            const roadW = W * 0.32 * (1 - depth * 0.88);
            const center = W / 2 + curve * depth * depth;
            const stripeH = Math.max(3, Math.floor(18 * (1 - depth * 0.7)));
            const stripe = Math.floor((i + this.scroll * 0.4) / stripeH) % 2;

            // Grass stripes
            ctx.fillStyle = stripe ? '#2d7a2d' : '#35932f';
            ctx.fillRect(0, y, W, 1);

            // Rumble strips
            ctx.fillStyle = stripe ? '#cc0000' : '#ffffff';
            const rumbleW = Math.max(2, roadW * 0.04);
            ctx.fillRect(center - roadW - rumbleW, y, rumbleW, 1);
            ctx.fillRect(center + roadW, y, rumbleW, 1);

            // Road surface
            ctx.fillStyle = stripe ? '#505050' : '#585858';
            ctx.fillRect(center - roadW, y, roadW * 2, 1);

            // Lane markings (dashed)
            const dashH = Math.max(2, Math.floor(12 * (1 - depth * 0.5)));
            const dash = Math.floor((i + this.scroll * 0.4) / dashH) % 2;
            if (dash) {
                ctx.fillStyle = 'rgba(255,255,255,0.7)';
                const laneW = roadW * 2 / LANES;
                for (let l = 1; l < LANES; l++) {
                    const lx = center - roadW + l * laneW;
                    ctx.fillRect(lx - 1, y, 2, 1);
                }
            }
        }
    },

    renderWalls(ctx, W, H, horizonY) {
        const dist = Math.max(0, this.wallDist);
        const depth = dist;
        const numLines = H - horizonY;
        const screenY = horizonY + numLines * (1 - depth);
        const roadW = W * 0.32 * (1 - depth * 0.88);
        const center = W / 2 + Math.sin(this.curvePhase) * 120 * depth * depth;
        const laneW = roadW * 2 / LANES;
        const wallH = Math.max(8, (1 - depth) * H * 0.15);
        const wallW = laneW * 0.85;

        const q = this.questions[Math.min(this.qIdx, this.questions.length - 1)];

        for (let i = 0; i < LANES; i++) {
            const lx = center - roadW + (i + 0.5) * laneW;

            // Wall shadow
            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.fillRect(lx - wallW / 2 + 3, screenY - wallH + 3, wallW, wallH);

            // Wall body (gradient)
            const wGrad = ctx.createLinearGradient(lx - wallW / 2, screenY - wallH, lx - wallW / 2, screenY);
            wGrad.addColorStop(0, WALL_COLORS[i]);
            wGrad.addColorStop(1, WALL_COLORS[i] + 'aa');
            ctx.fillStyle = wGrad;
            ctx.fillRect(lx - wallW / 2, screenY - wallH, wallW, wallH);

            // Wall border
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = Math.max(1, 2 * (1 - depth));
            ctx.strokeRect(lx - wallW / 2, screenY - wallH, wallW, wallH);

            // Wall label
            if (wallH > 15) {
                ctx.fillStyle = '#fff';
                ctx.font = `bold ${Math.max(10, wallH * 0.55)}px Kanit`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(WALL_LABELS[i], lx, screenY - wallH / 2);
            }
        }

        // Lane indicator (arrow showing current lane)
        if (this.state === 'APPROACHING') {
            const carLane = this.laneX;
            const arrowX = center - roadW + (carLane + 0.5) * laneW;
            const arrowY = screenY + 15;
            ctx.fillStyle = '#fff';
            ctx.globalAlpha = 0.5 + Math.sin(Date.now() * 0.008) * 0.3;
            ctx.font = `${Math.max(12, (1 - depth) * 30)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('▼', arrowX, arrowY);
            ctx.globalAlpha = 1;

            // Show drive prompt at bottom center
            if (this.wallDist > 0.8) {
                ctx.save();
                ctx.globalAlpha = 0.5 + Math.sin(Date.now() * 0.005) * 0.4;
                ctx.fillStyle = '#ffd740';
                ctx.font = `bold ${Math.min(22, W * 0.03)}px Kanit`;
                ctx.textAlign = 'center';
                ctx.fillText('กด ▲ เพื่อเดินหน้า', W / 2, H * 0.78);
                ctx.restore();
            }
        }
    },

    renderCar(ctx, W, H) {
        const roadW = W * 0.32;
        const laneW = roadW * 2 / LANES;
        const curve = Math.sin(this.curvePhase) * 120;
        const cx = W / 2 + curve * 0 - roadW + (this.laneX + 0.5) * laneW;
        const cy = H * 0.88;
        const carW = Math.min(laneW * 0.55, 50);
        const carH = carW * 1.8;

        ctx.save();
        ctx.translate(cx, cy);

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(3, carH * 0.45, carW * 0.7, carH * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Car body
        ctx.fillStyle = '#e63946';
        this.roundRect(ctx, -carW / 2, -carH / 2, carW, carH, 8);

        // Roof
        ctx.fillStyle = '#c62828';
        this.roundRect(ctx, -carW * 0.38, -carH * 0.25, carW * 0.76, carH * 0.35, 5);

        // Windshield
        ctx.fillStyle = '#80d8ff';
        this.roundRect(ctx, -carW * 0.32, -carH * 0.22, carW * 0.64, carH * 0.18, 3);

        // Rear window
        ctx.fillStyle = '#80d8ff';
        this.roundRect(ctx, -carW * 0.28, carH * 0.12, carW * 0.56, carH * 0.12, 3);

        // Wheels
        ctx.fillStyle = '#222';
        ctx.fillRect(-carW / 2 - 4, -carH * 0.35, 6, carH * 0.18);
        ctx.fillRect(carW / 2 - 2, -carH * 0.35, 6, carH * 0.18);
        ctx.fillRect(-carW / 2 - 4, carH * 0.18, 6, carH * 0.18);
        ctx.fillRect(carW / 2 - 2, carH * 0.18, 6, carH * 0.18);

        // Headlights
        ctx.fillStyle = '#ffeb3b';
        ctx.beginPath(); ctx.arc(-carW * 0.3, -carH / 2 + 2, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(carW * 0.3, -carH / 2 + 2, 4, 0, Math.PI * 2); ctx.fill();

        // Tail lights
        ctx.fillStyle = '#ff1744';
        ctx.beginPath(); ctx.arc(-carW * 0.3, carH / 2 - 2, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(carW * 0.3, carH / 2 - 2, 3, 0, Math.PI * 2); ctx.fill();

        ctx.restore();
    },

    renderResultText(ctx, W, H) {
        ctx.save();
        ctx.textAlign = 'center';
        if (this.resultCorrect) {
            ctx.fillStyle = '#2ed573';
            ctx.font = `bold ${Math.min(60, W * 0.08)}px Kanit`;
            ctx.shadowColor = '#000'; ctx.shadowBlur = 10;
            ctx.fillText(`✅ ถูกต้อง! +${this.resultCoins} เหรียญ`, W / 2, H * 0.5);
        } else {
            ctx.fillStyle = '#ff4757';
            ctx.font = `bold ${Math.min(60, W * 0.08)}px Kanit`;
            ctx.shadowColor = '#000'; ctx.shadowBlur = 10;
            ctx.fillText('💥 ผิด! ระเบิด!', W / 2, H * 0.5);
            // Show correct answer
            const q = this.questions[this.qIdx - 1];
            if (q) {
                ctx.fillStyle = '#fff';
                ctx.font = `${Math.min(24, W * 0.035)}px Kanit`;
                ctx.fillText(`คำตอบที่ถูก: ${WALL_LABELS[q.c]}. ${q.a[q.c]}`, W / 2, H * 0.56);
            }
        }
        ctx.restore();
    },

    renderCountdown(ctx, W, H) {
        ctx.save();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.min(120, W * 0.2)}px Outfit`;
        ctx.shadowColor = '#000'; ctx.shadowBlur = 20;
        const txt = this.countNum > 0 ? this.countNum.toString() : 'GO!';
        ctx.fillText(txt, W / 2, H / 2);
        ctx.restore();
    },

    roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        ctx.fill();
    }
};

window.addEventListener('load', () => G.init());
