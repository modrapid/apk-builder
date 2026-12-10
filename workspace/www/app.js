window.addEventListener('DOMContentLoaded', function () {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const canvasArea = document.getElementById('canvas-area');

    // UI Elements
    const hudScore = document.getElementById('hud-score');
    const hudGems = document.getElementById('hud-gems');
    const nextDot = document.getElementById('next-dot');
    const evoStrip = document.getElementById('evo-strip');
    const comboToast = document.getElementById('combo-toast');

    const startScreen = document.getElementById('start-screen');
    const pauseScreen = document.getElementById('pause-screen');
    const gameoverScreen = document.getElementById('gameover-screen');
    const startBestEl = document.getElementById('start-best');
    const startGemsEl = document.getElementById('start-gems');
    const endScoreEl = document.getElementById('end-score');
    const endBestEl = document.getElementById('end-best');
    const gameoverMsg = document.getElementById('gameover-msg');

    const startBtn = document.getElementById('start-btn');
    const resumeBtn = document.getElementById('resume-btn');
    const restartPauseBtn = document.getElementById('restart-pause-btn');
    const restartBtn = document.getElementById('restart-btn');
    const pauseBtn = document.getElementById('pause-btn');
    const soundBtn = document.getElementById('sound-btn');
    const iconSoundOn = document.getElementById('icon-sound-on');
    const iconSoundOff = document.getElementById('icon-sound-off');

    const btnShake = document.getElementById('btn-shake');
    const btnPop = document.getElementById('btn-pop');
    const btnHudAd = document.getElementById('btn-hud-ad');
    const startAdBtn = document.getElementById('start-ad-btn');
    const endAdBtn = document.getElementById('end-ad-btn');
    const popLabel = document.getElementById('pop-label');

    const adModal = document.getElementById('ad-modal');
    const adProgressFill = document.getElementById('ad-progress-fill');
    const adStatusText = document.getElementById('ad-status-text');

    // Persistent Storage (LocalStorage + Cookie Backup)
    const storage = {
        memory: {},
        get(key, fallback) {
            try {
                const v = window.localStorage.getItem(key);
                if (v !== null && v !== undefined) {
                    this.memory[key] = v;
                    return v;
                }
            } catch (e) {}
            try {
                const m = document.cookie.match(new RegExp('(?:^|; )' + key + '=([^;]*)'));
                if (m) {
                    const dec = decodeURIComponent(m[1]);
                    this.memory[key] = dec;
                    return dec;
                }
            } catch (e) {}
            return this.memory[key] !== undefined ? this.memory[key] : fallback;
        },
        set(key, val) {
            const s = String(val);
            this.memory[key] = s;
            try { window.localStorage.setItem(key, s); } catch (e) {}
            try {
                const exp = new Date(Date.now() + 3650 * 864e5).toUTCString();
                document.cookie = `\( {key}= \){encodeURIComponent(s)}; expires=${exp}; path=/; SameSite=Lax`;
            } catch (e) {}
        }
    };

    function vibrate(ms) {
        try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
    }

    // 10 Cute Mochi Evolution Tiers
    const TIERS = [
        { level: 0, name: 'Cherry', r: 16, top: '#ffccd5', bot: '#ff4d6d', points: 10 },
        { level: 1, name: 'Peach', r: 22, top: '#ffe5d9', bot: '#ff8fa3', points: 25 },
        { level: 2, name: 'Lemon', r: 28, top: '#fff3b0', bot: '#ffb703', points: 45 },
        { level: 3, name: 'Matcha', r: 35, top: '#d8f3dc', bot: '#52b788', points: 70 },
        { level: 4, name: 'Blueberry', r: 42, top: '#caf0f8', bot: '#0096c7', points: 100 },
        { level: 5, name: 'Grape', r: 50, top: '#e0aaff', bot: '#7b2cbf', points: 140 },
        { level: 6, name: 'Mango', r: 59, top: '#ffedd8', bot: '#fb8500', points: 190 },
        { level: 7, name: 'Sakura', r: 68, top: '#fff0f3', bot: '#ff758f', points: 250 },
        { level: 8, name: 'Galaxy', r: 78, top: '#cdb4db', bot: '#3a0ca3', points: 320 },
        { level: 9, name: 'King Mochi', r: 89, top: '#fff3b0', bot: '#f77f00', points: 500, crown: true }
    ];

    // Build Evolution Strip in Bottom Bar
    TIERS.forEach((t, idx) => {
        const dot = document.createElement('div');
        dot.className = 'evo-dot';
        const size = 10 + idx * 1.3;
        dot.style.width = `${size}px`;
        dot.style.height = `${size}px`;
        dot.style.background = `radial-gradient(circle at 30% 30%, ${t.top}, ${t.bot})`;
        evoStrip.appendChild(dot);
    });

    // Web Audio Synthesizer
    const sfx = {
        enabled: storage.get('merge_sound', '1') === '1',
        ctx: null,
        init() {
            try {
                if (!this.ctx) {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (AudioCtx) this.ctx = new AudioCtx();
                }
                if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
            } catch (e) {}
        },
        playTone(f1, f2, type, dur, vol = 0.14) {
            if (!this.enabled) return;
            try {
                this.init();
                if (!this.ctx) return;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = type;
                const now = this.ctx.currentTime;
                osc.frequency.setValueAtTime(f1, now);
                osc.frequency.exponentialRampToValueAtTime(f2, now + dur);
                gain.gain.setValueAtTime(vol, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.02);
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + dur + 0.02);
            } catch (e) {}
        },
        playDrop() { this.playTone(340, 220, 'sine', 0.1, 0.1); },
        playMerge(tier, combo) {
            const base = 320 + tier * 55 + Math.min(combo * 45, 220);
            this.playTone(base, base * 1.45, 'triangle', 0.2, 0.16);
        },
        playPower() { this.playTone(440, 880, 'sine', 0.25, 0.15); },
        playGameOver() { this.playTone(280, 100, 'sawtooth', 0.35, 0.12); }
    };

    iconSoundOn.style.display = sfx.enabled ? 'block' : 'none';
    iconSoundOff.style.display = sfx.enabled ? 'none' : 'block';

    // Game Variables
    let width = 380;
    let height = 560;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const JAR = { left: 18, right: 362, bottom: 540, dangerY: 96 };

    let state = 'START';
    let score = 0;
    let bestScore = parseInt(storage.get('merge_best', '0'), 10) || 0;
    let gems = parseInt(storage.get('merge_gems', '50'), 10);
    if (isNaN(gems)) gems = 50;

    let balls = [];
    let particles = [];
    let popups = [];

    let currentTier = 0;
    let nextTier = 1;
    let aimX = 190;
    let canDrop = true;
    let dropCooldown = 0;
    let popMode = false;

    let comboCount = 0;
    let comboTimer = 0;
    let overflowTimer = 0;
    let shakeFrames = 0;
    let isWatchingAd = false;

    function syncUI() {
        hudScore.textContent = score;
        hudGems.textContent = gems;
        startBestEl.textContent = bestScore;
        startGemsEl.textContent = gems;
        const nt = TIERS[nextTier];
        nextDot.style.background = `radial-gradient(circle at 30% 30%, ${nt.top}, ${nt.bot})`;
    }

    // =========================================================================
    // GOOGLE ADMOB / H5 GAMES REWARDED AD BRIDGE
    // When wrapping in Capacitor/Cordova or Google H5 AdSense, connect your
    // native AdMob RewardedAd.show() inside triggerRewardedAd().
    // =========================================================================
    function grantAdReward() {
        gems += 50;
        storage.set('merge_gems', gems);
        sfx.playPower();
        vibrate(30);
        syncUI();
        if (state === 'PLAYING') {
            addPopup(width / 2, JAR.dangerY + 50, '+50 ★ REWARD!', '#ffb703');
        }
    }

    function triggerRewardedAd() {
        if (isWatchingAd) return;
        isWatchingAd = true;
        const prevState = state;
        if (state === 'PLAYING') state = 'PAUSED';

        // 1. Check if Native AdMob Bridge (Capacitor / Cordova / Android Interface) exists
        if (window.admob && window.admob.rewarded) {
            window.admob.rewarded.show().then(() => {
                grantAdReward();
                isWatchingAd = false;
                if (prevState === 'PLAYING') state = 'PLAYING';
            }).catch(() => {
                isWatchingAd = false;
                if (prevState === 'PLAYING') state = 'PLAYING';
            });
            return;
        }

        // 2. Fallback Interactive Ad Preview (For Web / Testing before Play Store release)
        adModal.classList.remove('hidden');
        adProgressFill.style.width = '0%';
        let progress = 0;
        const duration = 2500; // 2.5 seconds preview
        const intervalTime = 50;
        const step = (intervalTime / duration) * 100;

        const timer = setInterval(() => {
            progress += step;
            adProgressFill.style.width = `${Math.min(progress, 100)}%`;
            const remaining = Math.ceil(((100 - progress) / 100) * (duration / 1000));
            adStatusText.textContent = remaining > 0
                ? `Reward in ${remaining}s... (+50 ★)`
                : 'Reward Granted!';

            if (progress >= 100) {
                clearInterval(timer);
                setTimeout(() => {
                    adModal.classList.add('hidden');
                    grantAdReward();
                    isWatchingAd = false;
                    if (prevState === 'PLAYING') state = 'PLAYING';
                }, 250);
            }
        }, intervalTime);
    }

    startAdBtn.addEventListener('click', triggerRewardedAd);
    endAdBtn.addEventListener('click', triggerRewardedAd);
    btnHudAd.addEventListener('click', triggerRewardedAd);

    function resize() {
        const rect = canvasArea.getBoundingClientRect();
        width = rect.width || 380;
        height = rect.height || 560;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        JAR.left = 16;
        JAR.right = width - 16;
        JAR.bottom = height - 12;
        JAR.dangerY = 92;
        aimX = Math.max(JAR.left + 35, Math.min(JAR.right - 35, aimX));
    }
    window.addEventListener('resize', resize);
    resize();

    function pickRandomDropTier() {
        return Math.floor(Math.random() * 4);
    }

    function initGame() {
        resize();
        score = 0;
        balls = [];
        particles = [];
        popups = [];
        currentTier = pickRandomDropTier();
        nextTier = pickRandomDropTier();
        aimX = width / 2;
        canDrop = true;
        dropCooldown = 0;
        popMode = false;
        popLabel.textContent = 'Magic Pop';
        btnPop.classList.remove('active-mode');
        comboCount = 0;
        comboTimer = 0;
        overflowTimer = 0;
        shakeFrames = 0;
        comboToast.classList.remove('show');
        syncUI();
    }

    function spawnParticles(x, y, color, count = 12) {
        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 1.5 + Math.random() * 4;
            particles.push({
                x, y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 3 + Math.random() * 4,
                color,
                life: 1
            });
        }
    }

    function addPopup(x, y, text, color = '#ff6b8b') {
        popups.push({ x, y, text, color, life: 1 });
    }

    function dropBall() {
        if (!canDrop || state !== 'PLAYING') return;
        const t = TIERS[currentTier];
        const clampedX = Math.max(JAR.left + t.r + 2, Math.min(JAR.right - t.r - 2, aimX));

        balls.push({
            id: Math.random(),
            x: clampedX,
            y: 52,
            vx: (Math.random() - 0.5) * 0.4,
            vy: 1.5,
            r: t.r,
            tier: currentTier,
            scale: 1,
            blinkTimer: 60 + Math.random() * 140,
            age: 0,
            merging: false
        });

        sfx.playDrop();
        vibrate(10);
        canDrop = false;
        dropCooldown = 26;
        currentTier = nextTier;
        nextTier = pickRandomDropTier();
        syncUI();
    }

    function getCanvasPos(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        return { x: clientX - rect.left, y: clientY - rect.top };
    }

    function handleMove(clientX) {
        if (state !== 'PLAYING') return;
        const pos = getCanvasPos(clientX, 0);
        const r = TIERS[currentTier].r;
        aimX = Math.max(JAR.left + r + 2, Math.min(JAR.right - r - 2, pos.x));
    }

    function handleTap(clientX, clientY) {
        if (state !== 'PLAYING') return;
        const pos = getCanvasPos(clientX, clientY);

        if (popMode) {
            for (let i = balls.length - 1; i >= 0; i--) {
                const b = balls[i];
                if (Math.hypot(pos.x - b.x, pos.y - b.y) <= b.r + 8) {
                    const t = TIERS[b.tier];
                    spawnParticles(b.x, b.y, t.bot, 18);
                    addPopup(b.x, b.y, 'POP!', '#ff4d6d');
                    balls.splice(i, 1);
                    gems -= 30;
                    storage.set('merge_gems', gems);
                    popMode = false;
                    popLabel.textContent = 'Magic Pop';
                    btnPop.classList.remove('active-mode');
                    sfx.playPower();
                    vibrate(25);
                    syncUI();
                    return;
                }
            }
            return;
        }

        handleMove(clientX);
        dropBall();
    }

    canvas.addEventListener('mousemove', (e) => handleMove(e.clientX));
    canvas.addEventListener('mousedown', (e) => handleTap(e.clientX, e.clientY));

    canvas.addEventListener('touchmove', (e) => {
        if (e.touches.length > 0) handleMove(e.touches[0].clientX);
    }, { passive: true });

    canvas.addEventListener('touchend', (e) => {
        if (e.changedTouches.length > 0) {
            handleTap(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        }
    }, { passive: true });

    // Power-up Buttons
    btnShake.addEventListener('click', () => {
        if (state !== 'PLAYING') return;
        if (gems < 20) {
            addPopup(width / 2, height / 2, 'Need 20 ★! Watch Ad', '#ef4444');
            vibrate(35);
            return;
        }
        gems -= 20;
        storage.set('merge_gems', gems);
        shakeFrames = 18;
        balls.forEach(b => {
            b.vy -= 4.5 + Math.random() * 3;
            b.vx += (Math.random() - 0.5) * 7;
        });
        sfx.playPower();
        vibrate(30);
        addPopup(width / 2, JAR.dangerY + 40, 'JAR SHAKEN!', '#ffb703');
        syncUI();
    });

    btnPop.addEventListener('click', () => {
        if (state !== 'PLAYING') return;
        if (popMode) {
            popMode = false;
            popLabel.textContent = 'Magic Pop';
            btnPop.classList.remove('active-mode');
            return;
        }
        if (gems < 30) {
            addPopup(width / 2, height / 2, 'Need 30 ★! Watch Ad', '#ef4444');
            vibrate(35);
            return;
        }
        if (balls.length === 0) return;
        popMode = true;
        popLabel.textContent = 'Tap Mochi!';
        btnPop.classList.add('active-mode');
        addPopup(width / 2, JAR.dangerY + 40, 'Tap any Mochi to Pop!', '#ff4d6d');
    });

    // Physics & Merge Simulation
    function update() {
        if (state !== 'PLAYING') return;

        if (shakeFrames > 0) shakeFrames--;

        if (!canDrop) {
            dropCooldown--;
            if (dropCooldown <= 0) canDrop = true;
        }

        if (comboTimer > 0) {
            comboTimer--;
            if (comboTimer === 0) {
                comboCount = 0;
                comboToast.classList.remove('show');
            }
        }

        const subSteps = 4;
        const gravity = 0.38 / subSteps;
        const restitution = 0.22;
        const damping = 0.992;

        for (let step = 0; step < subSteps; step++) {
            for (let i = 0; i < balls.length; i++) {
                const b = balls[i];
                b.vy += gravity;
                b.vx *= damping;
                b.vy *= damping;
                b.x += b.vx / subSteps;
                b.y += b.vy / subSteps;

                if (b.x - b.r < JAR.left) {
                    b.x = JAR.left + b.r;
                    b.vx = Math.abs(b.vx) * restitution;
                } else if (b.x + b.r > JAR.right) {
                    b.x = JAR.right - b.r;
                    b.vx = -Math.abs(b.vx) * restitution;
                }

                if (b.y + b.r > JAR.bottom) {
                    b.y = JAR.bottom - b.r;
                    b.vy = -Math.abs(b.vy) * restitution;
                    b.vx *= 0.92;
                }
            }

            for (let i = 0; i < balls.length; i++) {
                for (let j = i + 1; j < balls.length; j++) {
                    const a = balls[i];
                    const b = balls[j];
                    if (a.merging || b.merging) continue;

                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const dist = Math.hypot(dx, dy);
                    const minDist = a.r + b.r;

                    if (dist < minDist) {
                        if (a.tier === b.tier && a.tier < TIERS.length - 1) {
                            a.merging = true;
                            b.merging = true;
                            const nextLvl = a.tier + 1;
                            const nt = TIERS[nextLvl];
                            const mx = (a.x + b.x) / 2;
                            const my = (a.y + b.y) / 2;

                            comboCount++;
                            comboTimer = 110;
                            const mult = Math.min(comboCount, 5);
                            const pts = nt.points * mult;
                            score += pts;

                            if (nextLvl >= 3 || comboCount >= 2) {
                                const earnedStars = nextLvl >= 5 ? 3 : 1;
                                gems += earnedStars;
                                storage.set('merge_gems', gems);
                            }

                            if (score > bestScore) {
                                bestScore = score;
                                storage.set('merge_best', bestScore);
                            }

                            sfx.playMerge(nextLvl, comboCount);
                            vibrate(14 + nextLvl * 2);
                            spawnParticles(mx, my, nt.bot, 14);
                            addPopup(mx, my - 10, `+${pts}`, nt.bot);

                            if (comboCount >= 2) {
                                comboToast.textContent = `Merge Combo x${mult}!`;
                                comboToast.classList.add('show');
                            }

                            balls.push({
                                id: Math.random(),
                                x: mx,
                                y: my,
                                vx: (a.vx + b.vx) * 0.3,
                                vy: -1.8,
                                r: nt.r,
                                tier: nextLvl,
                                scale: 0.45,
                                blinkTimer: 80,
                                age: 20,
                                merging: false
                            });

                            syncUI();
                            continue;
                        }

                        const nx = dist > 0.001 ? dx / dist : 0;
                        const ny = dist > 0.001 ? dy / dist : 1;
                        const overlap = minDist - dist;

                        const totalMass = a.r + b.r;
                        const m1 = b.r / totalMass;
                        const m2 = a.r / totalMass;

                        a.x -= nx * overlap * m1 * 0.85;
                        a.y -= ny * overlap * m1 * 0.85;
                        b.x += nx * overlap * m2 * 0.85;
                        b.y += ny * overlap * m2 * 0.85;

                        const rvx = b.vx - a.vx;
                        const rvy = b.vy - a.vy;
                        const velAlongNormal = rvx * nx + rvy * ny;

                        if (velAlongNormal < 0) {
                            const jImp = -(1 + restitution) * velAlongNormal;
                            a.vx -= jImp * nx * m1;
                            a.vy -= jImp * ny * m1;
                            b.vx += jImp * nx * m2;
                            b.vy += jImp * ny * m2;
                        }
                    }
                }
            }

            balls = balls.filter(b => !b.merging);
        }

        let isOverflowing = false;
        balls.forEach(b => {
            b.age++;
            b.scale += (1 - b.scale) * 0.22;
            b.blinkTimer--;
            if (b.blinkTimer < -8) b.blinkTimer = 80 + Math.random() * 140;

            if (b.age > 75 && b.y - b.r < JAR.dangerY) {
                isOverflowing = true;
            }
        });

        if (isOverflowing) {
            overflowTimer++;
            if (overflowTimer > 95) {
                triggerGameOver();
            }
        } else {
            overflowTimer = Math.max(0, overflowTimer - 2);
        }

        particles.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.life -= 0.035;
        });
        particles = particles.filter(p => p.life > 0);

        popups.forEach(p => {
            p.y -= 1.2;
            p.life -= 0.025;
        });
        popups = popups.filter(p => p.life > 0);
    }

    function drawMochiOrb(x, y, r, tierIdx, scale = 1, isBlinking = false) {
        const t = TIERS[tierIdx];
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);

        ctx.fillStyle = 'rgba(45, 52, 54, 0.08)';
        ctx.beginPath();
        ctx.arc(0, 3, r, 0, Math.PI * 2);
        ctx.fill();

        const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.15, 0, 0, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.3, t.top);
        grad.addColorStop(1, t.bot);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        if (tierIdx >= 4) {
            ctx.fillStyle = t.bot;
            ctx.beginPath();
            ctx.ellipse(-r * 0.58, -r * 0.72, r * 0.22, r * 0.32, -0.35, 0, Math.PI * 2);
            ctx.ellipse(r * 0.58, -r * 0.72, r * 0.22, r * 0.32, 0.35, 0, Math.PI * 2);
            ctx.fill();
        }

        if (t.crown) {
            ctx.fillStyle = '#ffb703';
            ctx.beginPath();
            ctx.moveTo(-r * 0.35, -r * 0.88);
            ctx.lineTo(-r * 0.22, -r * 1.25);
            ctx.lineTo(0, -r * 1.0);
            ctx.lineTo(r * 0.22, -r * 1.25);
            ctx.lineTo(r * 0.35, -r * 0.88);
            ctx.closePath();
            ctx.fill();
        }

        const eyeOffset = r * 0.32;
        const eyeY = -r * 0.05;
        const eyeR = Math.max(1.8, r * 0.095);

        ctx.fillStyle = '#2d3436';
        if (isBlinking) {
            ctx.lineWidth = Math.max(1.5, r * 0.06);
            ctx.strokeStyle = '#2d3436';
            ctx.beginPath();
            ctx.moveTo(-eyeOffset - eyeR, eyeY);
            ctx.lineTo(-eyeOffset + eyeR, eyeY);
            ctx.moveTo(eyeOffset - eyeR, eyeY);
            ctx.lineTo(eyeOffset + eyeR, eyeY);
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.arc(-eyeOffset, eyeY, eyeR, 0, Math.PI * 2);
            ctx.arc(eyeOffset, eyeY, eyeR, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(-eyeOffset - eyeR * 0.3, eyeY - eyeR * 0.3, eyeR * 0.38, 0, Math.PI * 2);
            ctx.arc(eyeOffset - eyeR * 0.3, eyeY - eyeR * 0.3, eyeR * 0.38, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.fillStyle = 'rgba(255, 77, 109, 0.35)';
        ctx.beginPath();
        ctx.ellipse(-eyeOffset * 1.35, eyeY + r * 0.22, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
        ctx.ellipse(eyeOffset * 1.35, eyeY + r * 0.22, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#2d3436';
        ctx.lineWidth = Math.max(1.5, r * 0.065);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, eyeY + r * 0.14, r * 0.14, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();

        ctx.restore();
    }

    function draw() {
        ctx.clearRect(0, 0, width, height);

        ctx.save();
        if (shakeFrames > 0) {
            ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
        }

        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        ctx.roundRect(JAR.left, JAR.dangerY - 12, JAR.right - JAR.left, JAR.bottom - JAR.dangerY + 12, [12, 12, 26, 26]);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 4;
        ctx.stroke();

        const dangerAlpha = overflowTimer > 0 ? 0.4 + 0.5 * Math.sin(overflowTimer * 0.35) : 0.35;
        ctx.save();
        ctx.setLineDash([7, 6]);
        ctx.strokeStyle = `rgba(255, 77, 109, ${dangerAlpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(JAR.left + 8, JAR.dangerY);
        ctx.lineTo(JAR.right - 8, JAR.dangerY);
        ctx.stroke();
        ctx.restore();

        if (state === 'PLAYING' && canDrop && !popMode) {
            const t = TIERS[currentTier];
            const clampedX = Math.max(JAR.left + t.r + 2, Math.min(JAR.right - t.r - 2, aimX));

            ctx.save();
            ctx.setLineDash([4, 5]);
            ctx.strokeStyle = 'rgba(255, 107, 139, 0.45)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(clampedX, 52 + t.r);
            ctx.lineTo(clampedX, JAR.bottom);
            ctx.stroke();
            ctx.restore();

            drawMochiOrb(clampedX, 52, t.r, currentTier, 1, false);
        }

        balls.forEach(b => {
            drawMochiOrb(b.x, b.y, b.r, b.tier, b.scale, b.blinkTimer < 0);
        });

        particles.forEach(p => {
            ctx.save();
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });

        popups.forEach(p => {
            ctx.save();
            ctx.globalAlpha = p.life;
            ctx.font = '900 16px -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(p.text, p.x + 1, p.y + 1);
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, p.x, p.y);
            ctx.restore();
        });

        ctx.restore();
    }

    function startGame() {
        sfx.init();
        vibrate(15);
        initGame();
        state = 'PLAYING';
        startScreen.classList.add('hidden');
        pauseScreen.classList.add('hidden');
        gameoverScreen.classList.add('hidden');
    }

    function togglePause() {
        if (state === 'PLAYING') {
            state = 'PAUSED';
            pauseScreen.classList.remove('hidden');
        } else if (state === 'PAUSED') {
            state = 'PLAYING';
            pauseScreen.classList.add('hidden');
        }
    }

    function triggerGameOver() {
        state = 'GAMEOVER';
        sfx.playGameOver();
        vibrate(60);

        const bonusGems = Math.floor(score / 150);
        if (bonusGems > 0) {
            gems += bonusGems;
            storage.set('merge_gems', gems);
        }

        if (score >= bestScore && score > 0) {
            gameoverMsg.textContent = `🎉 New Record! Earned +${bonusGems} Bonus Stars!`;
        } else {
            gameoverMsg.textContent = `Awesome merge! Earned +${bonusGems} Bonus Stars!`;
        }

        endScoreEl.textContent = score;
        endBestEl.textContent = bestScore;
        syncUI();
        gameoverScreen.classList.remove('hidden');
    }

    startBtn.addEventListener('click', startGame);
    restartBtn.addEventListener('click', startGame);
    restartPauseBtn.addEventListener('click', startGame);
    resumeBtn.addEventListener('click', togglePause);
    pauseBtn.addEventListener('click', () => {
        if (state === 'PLAYING' || state === 'PAUSED') togglePause();
    });

    soundBtn.addEventListener('click', () => {
        sfx.enabled = !sfx.enabled;
        storage.set('merge_sound', sfx.enabled ? '1' : '0');
        iconSoundOn.style.display = sfx.enabled ? 'block' : 'none';
        iconSoundOff.style.display = sfx.enabled ? 'none' : 'block';
    });

    function loop() {
        update();
        draw();
        requestAnimationFrame(loop);
    }

    syncUI();
    initGame();
    loop();
});