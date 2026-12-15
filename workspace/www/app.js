/* =====================================================================
   Mochi Sky Jump - Nibuo Edition
   ---------------------------------------------------------------------
   ★ শুধু নিচের CONFIG অংশে আপনার Ad কোড / ইমেইল বসান ★
   ===================================================================== */
const CONFIG = {
    gameName: 'Mochi Sky Jump',
    brandName: 'Nibuo',
    brandUrl: 'https://nibuo.com',
    shareUrl: 'https://play.nibuo.com',
    version: '1.0.6',

    contactEmail: 'support@nibuo.com',      // <-- আপনার ইমেইল দিন
    effectiveDate: 'December 11, 2026',

    ads: {
        enabled: true,
        requireConsent: true,                    // true = Accept করার পর Ads লোড হবে

                // Banner (300x250). Adsterra হলে key + src দিন। অন্য নেটওয়ার্ক হলে html এ পুরো কোড বসান।
        banner: {
            key: '863404232516484a08c1efecd0ec9ff3',
            src: 'https://bicea.org/22/863404232516484a08c1efecd0ec9ff3',
            width: 300,
            height: 250,
            html: ''                             // কাস্টম ব্যানার কোড (ঐচ্ছিক), এখানে পুরো স্ক্রিপ্ট ট্যাগ বসাতে পারেন
        },

        // Popunder: Play চাপলে লোড হবে, নির্দিষ্ট বিরতিতে একবার
        popunder: {
            src: 'https://afders.org/1/8722e003721e4705eaf84ba39db48c19', // Popunder স্ক্রিপ্ট URL
            directLink: '',                      // স্ক্রিপ্টের বদলে Direct Link দিলে Play চাপলে নতুন ট্যাবে খুলবে
            intervalMin: 20                      // কত মিনিট পর পর আবার দেখাবে
        }
    }
};

const LEGAL = {
    privacy: {
        title: 'Privacy Policy',
        html: `
<p><i>Effective date: ${CONFIG.effectiveDate}</i></p>
<p>${CONFIG.gameName} ("the Game") is a free browser game hosted on ${CONFIG.brandName} (${CONFIG.brandUrl}). Your privacy matters. This policy explains what is stored and how ads work.</p>
<h3>1. Information we store</h3>
<p>The Game does not require an account. Your best score, star balance, unlocked skins, sound setting, daily-gift date and consent choice are saved only on your own device using localStorage and a small cookie. We do not receive this data on a server.</p>
<h3>2. Advertising</h3>
<p>The Game shows banner ads and may open a pop-under ad. These ads are provided by third-party ad networks, which may use cookies, device identifiers, IP address and similar technologies to show and measure ads. We do not control and cannot access that data. You can decline ads/cookies from Menu &rarr; Ads &amp; Cookies, or clear cookies in your browser.</p>
<h3>3. Device features</h3>
<p>The Game may use vibration, sound, fullscreen, screen wake lock (to keep the screen on while playing) and persistent storage (to keep your progress). No camera, microphone, contacts or precise location are used.</p>
<h3>4. Children</h3>
<p>The Game is intended for a general audience and is not directed to children under 13. If you believe a child has provided personal data, contact us and we will help.</p>
<h3>5. External links</h3>
<p>Ads and links may open third-party sites. We are not responsible for their content or privacy practices.</p>
<h3>6. Changes</h3>
<p>We may update this policy. The effective date above shows the latest version.</p>
<h3>7. Contact</h3>
<p><a href="mailto:${CONFIG.contactEmail}">${CONFIG.contactEmail}</a></p>`
    },
    terms: {
        title: 'Terms of Service',
        html: `
<p><i>Effective date: ${CONFIG.effectiveDate}</i></p>
<p>By playing ${CONFIG.gameName} you agree to these terms.</p>
<h3>1. Use of the Game</h3>
<p>The Game is provided free for personal, non-commercial entertainment. Do not copy, resell, reverse engineer, cheat, or tamper with the Game or its saved data.</p>
<h3>2. Virtual items</h3>
<p>Stars and skins are virtual items with no cash value. They cannot be exchanged, sold or refunded, and may be reset if saved data is cleared from your device.</p>
<h3>3. Advertising</h3>
<p>The Game is supported by ads, including banners and pop-unders served by third parties. We are not responsible for ad content or any third-party site you visit through an ad.</p>
<h3>4. Availability</h3>
<p>The Game is provided "as is" without warranties. We do not guarantee uninterrupted or error-free operation and may change or remove features at any time.</p>
<h3>5. Limitation of liability</h3>
<p>To the maximum extent permitted by law, we are not liable for any loss or damage arising from your use of the Game.</p>
<h3>6. Changes</h3>
<p>We may update these terms. Continued use means you accept the updated terms.</p>
<h3>7. Contact</h3>
<p><a href="mailto:${CONFIG.contactEmail}">${CONFIG.contactEmail}</a></p>`
    }
};

window.addEventListener('DOMContentLoaded', function () {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    const wrapper = document.getElementById('game-wrapper');

    // UI Elements
    const hudScore = document.getElementById('hud-score');
    const hudStars = document.getElementById('hud-stars');
    const buffShield = document.getElementById('buff-shield');
    const buffMagnet = document.getElementById('buff-magnet');
    const comboBadge = document.getElementById('combo-badge');
    const touchZones = document.getElementById('touch-zones');
    const milestoneBanner = document.getElementById('milestone-banner');
    const dailyGiftBtn = document.getElementById('daily-gift-btn');

    const startScreen = document.getElementById('start-screen');
    const shopScreen = document.getElementById('shop-screen');
    const pauseScreen = document.getElementById('pause-screen');
    const gameoverScreen = document.getElementById('gameover-screen');
    const menuScreen = document.getElementById('menu-screen');
    const howtoScreen = document.getElementById('howto-screen');
    const legalScreen = document.getElementById('legal-screen');
    const legalTitle = document.getElementById('legal-title');
    const legalBody = document.getElementById('legal-body');
    const consentBar = document.getElementById('consent-bar');

    const gameoverTitle = document.getElementById('gameover-title');
    const gameoverMsg = document.getElementById('gameover-msg');
    const startBestEl = document.getElementById('start-best');
    const startStarsEl = document.getElementById('start-stars');
    const shopStarsEl = document.getElementById('shop-stars');
    const skinsGrid = document.getElementById('skins-grid');
    const endScoreEl = document.getElementById('end-score');
    const endBestEl = document.getElementById('end-best');
    const endStarsEl = document.getElementById('end-stars');
    const countEl = document.getElementById('countdown');
    const startMascot = document.getElementById('start-mascot');
    const endMascot = document.getElementById('end-mascot');

    const startBtn = document.getElementById('start-btn');
    const openShopBtn = document.getElementById('open-shop-btn');
    const endShopBtn = document.getElementById('end-shop-btn');
    const closeShopBtn = document.getElementById('close-shop-btn');
    const resumeBtn = document.getElementById('resume-btn');
    const quitBtn = document.getElementById('quit-btn');
    const restartBtn = document.getElementById('restart-btn');
    const pauseBtn = document.getElementById('pause-btn');
    const soundBtn = document.getElementById('sound-btn');
    const iconSoundOn = document.getElementById('icon-sound-on');
    const iconSoundOff = document.getElementById('icon-sound-off');
    const menuBtn = document.getElementById('menu-btn');
    const shareBtn = document.getElementById('share-btn');

    // Multi-Layer Persistent Storage (LocalStorage + Cookie Fallback so data never gets lost on refresh/replace)
    const storage = {
        memory: {},
        get(key, fallback) {
            try {
                const lsVal = window.localStorage.getItem(key);
                if (lsVal !== null && lsVal !== undefined) {
                    this.memory[key] = lsVal;
                    return lsVal;
                }
            } catch (e) {}

            try {
                const match = document.cookie.match(new RegExp('(?:^|; )' + key.replace(/([.$?*|{}()[\]\\/+^])/g, '\\$1') + '=([^;]*)'));
                if (match) {
                    const decoded = decodeURIComponent(match[1]);
                    this.memory[key] = decoded;
                    try { window.localStorage.setItem(key, decoded); } catch (e) {}
                    return decoded;
                }
            } catch (e) {}

            return this.memory[key] !== undefined ? this.memory[key] : fallback;
        },
        set(key, val) {
            const strVal = String(val);
            this.memory[key] = strVal;
            try {
                window.localStorage.setItem(key, strVal);
            } catch (e) {}
            try {
                const expires = new Date(Date.now() + 3650 * 864e5).toUTCString();
                document.cookie = `${key}=${encodeURIComponent(strVal)}; expires=${expires}; path=/; SameSite=Lax`;
            } catch (e) {}
        }
    };

    let vibOn = storage.get('mochi_vib', '1') === '1';
    // Subtle Haptic Feedback on Mobile Devices
    function vibrate(ms) {
        try {
            if (vibOn && navigator.vibrate) navigator.vibrate(ms);
        } catch (e) {}
    }

    /* ===================== Links ===================== */
    function openLink(url) {
        if (!url) return;
        try {
            if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.openLink && /^https?:/i.test(url)) {
                window.Telegram.WebApp.openLink(url);
                return;
            }
        } catch (e) {}
        let w = null;
        try { w = window.open(url, '_blank', 'noopener,noreferrer'); } catch (e) {}
        if (!w) {
            try { window.location.href = url; } catch (e) {}
        }
    }

    document.addEventListener('click', (e) => {
        const ext = e.target.closest('a[data-ext]');
        if (ext) {
            e.preventDefault();
            openLink(ext.href);
            return;
        }
        const legal = e.target.closest('[data-legal]');
        if (legal) {
            e.preventDefault();
            openLegal(legal.dataset.legal);
        }
    });

    /* ===================== Device Permissions / Features ===================== */
    let wakeLock = null;
    async function lockScreen() {
        try {
            if ('wakeLock' in navigator && !wakeLock) {
                wakeLock = await navigator.wakeLock.request('screen');
                wakeLock.addEventListener('release', () => { wakeLock = null; });
            }
        } catch (e) { wakeLock = null; }
    }
    function unlockScreen() {
        try { if (wakeLock) wakeLock.release(); } catch (e) {}
        wakeLock = null;
    }

    let persistAsked = false;
    function requestPersistentStorage() {
        if (persistAsked) return;
        persistAsked = true;
        try {
            if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        } catch (e) {}
    }

    function toggleFullscreen() {
        try {
            const doc = document;
            const el = doc.documentElement;
            if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
                const req = el.requestFullscreen || el.webkitRequestFullscreen;
                if (req) req.call(el);
            } else {
                const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
                if (exit) exit.call(doc);
            }
        } catch (e) {}
    }

        function shareGame() {
        const shareUrl = CONFIG.shareUrl || 'https://play.nibuo.com';
        const data = {
            title: CONFIG.gameName,
            text: `Play ${CONFIG.gameName} on ${CONFIG.brandName}! Can you beat my best score of ${bestScore}?`,
            url: shareUrl
        };
        if (navigator.share) {
            navigator.share(data).catch(() => {});
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(`${data.text} ${data.url}`).then(() => {
                showMilestone('🔗 Link copied!');
            }).catch(() => {});
        }
    }


    /* ===================== Ads ===================== */
    // NOTE: script tags are built from split strings so this file stays safe even when inlined into an HTML page.
    const SCRIPT_OPEN = '<scr' + 'ipt>';
    const SCRIPT_CLOSE = '</scr' + 'ipt>';

    const ads = {
        consent: storage.get('mochi_consent', ''),
        isPlaceholder(v) { return !v || /YOUR_/i.test(v); },
        allowed() {
            if (!CONFIG.ads.enabled) return false;
            if (CONFIG.ads.requireConsent && this.consent !== 'yes') return false;
            return true;
        },
        renderBanners() {
            if (!this.allowed()) return;
            const b = CONFIG.ads.banner;
            let inner = '';
            if (b.html && !this.isPlaceholder(b.html)) {
                inner = b.html;
            } else if (!this.isPlaceholder(b.key) && !this.isPlaceholder(b.src)) {
                const opts = JSON.stringify({ key: b.key, format: 'iframe', height: b.height, width: b.width, params: {} });
                inner = SCRIPT_OPEN + 'atOptions = ' + opts + ';' + SCRIPT_CLOSE + '<scr' + 'ipt src="' + b.src + '">' + SCRIPT_CLOSE;
            } else {
                return;
            }
            document.querySelectorAll('.ad-slot').forEach((el) => {
                if (el.dataset.loaded) return;
                el.dataset.loaded = '1';
                const frame = document.createElement('iframe');
                frame.width = b.width;
                frame.height = b.height;
                frame.setAttribute('scrolling', 'no');
                frame.setAttribute('frameborder', '0');
                frame.setAttribute('title', 'Advertisement');
                frame.srcdoc = '<!DOCTYPE html><html><head><base target="_blank"></head><body style="margin:0;overflow:hidden;background:transparent">' + inner + '</body></html>';
                el.appendChild(frame);
                el.classList.add('has-ad');
            });
        },
        maybePopunder() {
            if (!this.allowed()) return;
            const p = CONFIG.ads.popunder;
            const hasScript = !this.isPlaceholder(p.src);
            const hasLink = !!p.directLink;
            if (!hasScript && !hasLink) return;
            const last = parseInt(storage.get('mochi_pop', '0'), 10) || 0;
            if (Date.now() - last < p.intervalMin * 60000) return;
            storage.set('mochi_pop', Date.now());
            if (hasLink) {
                try { window.open(p.directLink, '_blank'); window.focus(); } catch (e) {}
            } else if (!document.getElementById('popunder-js')) {
                const s = document.createElement('script');
                s.id = 'popunder-js';
                s.async = true;
                s.src = p.src;
                document.body.appendChild(s);
            }
        },
        setConsent(val) {
            this.consent = val;
            storage.set('mochi_consent', val);
            consentBar.classList.add('hidden');
            this.renderBanners();
        },
        showConsent() {
            consentBar.classList.remove('hidden');
        }
    };

    document.getElementById('consent-yes').addEventListener('click', () => ads.setConsent('yes'));
    document.getElementById('consent-no').addEventListener('click', () => ads.setConsent('no'));
    if (CONFIG.ads.enabled && CONFIG.ads.requireConsent && !ads.consent) ads.showConsent();
    ads.renderBanners();

    /* ===================== Overlay layers + Android Back button ===================== */
    let uiPushed = false;
    let gamePushed = false;
    let ignorePop = 0;

    function isOpen(el) { return !el.classList.contains('hidden'); }
    function anySubOpen() { return [menuScreen, howtoScreen, legalScreen, shopScreen].some(isOpen); }

    function syncUiHistory() {
        if (anySubOpen()) {
            if (!uiPushed) {
                try { history.pushState({ ui: 1 }, ''); } catch (e) {}
                uiPushed = true;
            }
        } else if (uiPushed) {
            uiPushed = false;
            ignorePop++;
            history.back();
        }
    }

    function openSub(el) {
        el.classList.remove('hidden');
        syncUiHistory();
    }
    function closeSub(el) {
        el.classList.add('hidden');
        syncUiHistory();
    }

    window.addEventListener('popstate', () => {
        if (ignorePop > 0) { ignorePop--; return; }
        if (uiPushed) {
            uiPushed = false;
            if (isOpen(legalScreen)) legalScreen.classList.add('hidden');
            else if (isOpen(howtoScreen)) howtoScreen.classList.add('hidden');
            else if (isOpen(menuScreen)) menuScreen.classList.add('hidden');
            else if (isOpen(shopScreen)) closeShop();
            syncUiHistory();
            return;
        }
        if (gamePushed) {
            gamePushed = false;
            if (state === 'PLAYING') {
                togglePause();
                try { history.pushState({ g: 1 }, ''); } catch (e) {}
                gamePushed = true;
            } else {
                quitToHome(true);
            }
        }
    });

    function openLegal(type) {
        const doc = LEGAL[type];
        if (!doc) return;
        legalTitle.textContent = doc.title;
        legalBody.innerHTML = doc.html;
        legalBody.scrollTop = 0;
        openSub(legalScreen);
    }

    // Menu
    menuBtn.addEventListener('click', () => openSub(menuScreen));
    document.getElementById('close-menu-btn').addEventListener('click', () => closeSub(menuScreen));
    document.getElementById('close-howto-btn').addEventListener('click', () => closeSub(howtoScreen));
    document.getElementById('close-legal-btn').addEventListener('click', () => closeSub(legalScreen));
    shareBtn.addEventListener('click', shareGame);
    document.getElementById('howto-btn').addEventListener('click', () => openSub(howtoScreen));

    menuScreen.addEventListener('click', (e) => {
        const item = e.target.closest('[data-action]');
        if (!item) return;
        const act = item.dataset.action;
        vibrate(8);
        if (act === 'play') {
            startGame();
        } else if (act === 'skins') {
            openShop('START');
            menuScreen.classList.add('hidden');
            syncUiHistory();
        } else if (act === 'howto') {
            openSub(howtoScreen);
        } else if (act === 'privacy' || act === 'terms') {
            openLegal(act);
        } else if (act === 'fullscreen') {
            toggleFullscreen();
        } else if (act === 'share') {
            shareGame();
        } else if (act === 'adsettings') {
            closeSub(menuScreen);
            ads.showConsent();
        } else if (act === 'sound') {
            toggleSound();
        } else if (act === 'vibration') {
            vibOn = !vibOn;
            storage.set('mochi_vib', vibOn ? '1' : '0');
            syncToggles();
            if (vibOn) vibrate(20);
        } else if (act === 'nibuo') {
            openLink(CONFIG.brandUrl);
        }
    });

    // Cute Mochi Skins Configuration
    const SKINS = [
        { id: 'sakura', name: 'Sakura Mochi', cost: 0, top: '#ffffff', mid: '#fff0f3', bot: '#ffccd5', ear: '#ffccd5', crown: false },
        { id: 'matcha', name: 'Matcha Tea', cost: 25, top: '#f4fff8', mid: '#d8f3dc', bot: '#95d5b2', ear: '#74c69d', crown: false },
        { id: 'berry', name: 'Blueberry', cost: 50, top: '#f0f7ff', mid: '#d0e8ff', bot: '#90caf9', ear: '#64b5f6', crown: false },
        { id: 'strawberry', name: 'Strawberry Cat', cost: 75, top: '#fff5f7', mid: '#ffccd5', bot: '#ff8fa3', ear: '#ff4d6d', crown: false },
        { id: 'royal', name: 'Royal Gold', cost: 100, top: '#fffdf0', mid: '#fff3b0', bot: '#ffd166', ear: '#ffb703', crown: true },
        { id: 'cosmic', name: 'Cosmic Galaxy', cost: 150, top: '#f3e8ff', mid: '#d8b4fe', bot: '#9333ea', ear: '#7e22ce', crown: true }
    ];

    let unlockedSkins = ['sakura'];
    try {
        const savedSkins = JSON.parse(storage.get('mochi_unlocked', '["sakura"]'));
        if (Array.isArray(savedSkins) && savedSkins.length > 0) unlockedSkins = savedSkins;
    } catch (e) {}

    let selectedSkinId = storage.get('mochi_skin', 'sakura');

    function getActiveSkin() {
        return SKINS.find(s => s.id === selectedSkinId) || SKINS[0];
    }

    function applyPreviewSkin() {
        const skin = getActiveSkin();
        [startMascot, endMascot].forEach(el => {
            if (!el) return;
            el.style.setProperty('--skin-bg', skin.mid);
            el.style.setProperty('--skin-shadow', skin.bot);
        });
    }

    // Sound Synthesizer & Relaxing Ambient Chime
    const sfx = {
        enabled: storage.get('mochi_sound', '1') === '1',
        ctx: null,
        bgmInterval: null,
        noteIdx: 0,
        init() {
            try {
                if (!this.ctx) {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (AudioCtx) this.ctx = new AudioCtx();
                }
                if (this.ctx && this.ctx.state === 'suspended') {
                    this.ctx.resume().catch(() => {});
                }
            } catch (e) {}
        },
        startBGM() {
            if (this.bgmInterval) return;
            const melody = [523.25, 659.25, 783.99, 1046.50, 783.99, 659.25, 587.33, 783.99];
            this.bgmInterval = setInterval(() => {
                if (!this.enabled || state !== 'PLAYING') return;
                const freq = melody[this.noteIdx % melody.length];
                this.noteIdx++;
                this.playTone(freq, freq * 1.01, 'sine', 0.45, 0.028);
            }, 650);
        },
        playTone(freqStart, freqEnd, type, duration, vol = 0.14) {
            if (!this.enabled) return;
            try {
                this.init();
                if (!this.ctx) return;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = type;
                const now = this.ctx.currentTime;
                osc.frequency.setValueAtTime(freqStart, now);
                osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
                gain.gain.setValueAtTime(vol, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.02);
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + duration + 0.02);
            } catch (e) {}
        },
        playJump(isSpring) {
            this.playTone(isSpring ? 340 : 260, isSpring ? 920 : 560, 'sine', 0.16, 0.14);
        },
        playStar(combo) {
            const pitchBoost = Math.min(combo * 40, 320);
            this.playTone(580 + pitchBoost, 960 + pitchBoost, 'triangle', 0.16, 0.14);
        },
        playPowerup() {
            this.playTone(420, 1120, 'sine', 0.32, 0.16);
        },
        playShieldSave() {
            this.playTone(300, 780, 'triangle', 0.28, 0.18);
        },
        playBonk() {
            this.playTone(220, 80, 'sawtooth', 0.25, 0.15);
        },
        playGameOver() {
            this.playTone(290, 95, 'sawtooth', 0.35, 0.12);
        }
    };

    // Unlock audio on the very first user gesture (browser autoplay policy)
    ['pointerdown', 'touchstart', 'keydown'].forEach(evt => {
        window.addEventListener(evt, function once() {
            sfx.init();
            requestPersistentStorage();
            window.removeEventListener(evt, once);
        }, { passive: true });
    });

    // Sync Sound Icon on Boot
    iconSoundOn.style.display = sfx.enabled ? 'block' : 'none';
    iconSoundOff.style.display = sfx.enabled ? 'none' : 'block';

    // Game State
    let width = 400;
    let height = 700;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let state = 'START';
    let prevScreen = 'START';
    let score = 0;
    let bestScore = parseInt(storage.get('mochi_best', '0'), 10) || 0;
    let totalStars = parseInt(storage.get('mochi_stars', '0'), 10) || 0;
    let runStars = 0, starsDirty = false, shownScore = -1, frameN = 0;
    let sprites = {}, spriteScale = 2, viewScale = 1;
    function flushSave() {
        if (starsDirty) { starsDirty = false; storage.set('mochi_stars', totalStars); }
    }
    function paintScore() {
        if (score !== shownScore) { shownScore = score; paintScore(); }
    }

    let starCombo = 0;
    let comboTimer = 0;
    let shakeTimer = 0;
    let nextMilestone = 1000;

    // Check Daily Gift
    const todayKey = new Date().toDateString();
    if (storage.get('mochi_daily', '') === todayKey) {
        dailyGiftBtn.classList.add('claimed');
    }

    dailyGiftBtn.addEventListener('click', () => {
        if (storage.get('mochi_daily', '') === todayKey) return;
        storage.set('mochi_daily', todayKey);
        totalStars += 20;
        storage.set('mochi_stars', totalStars);
        sfx.playPowerup();
        vibrate(25);
        dailyGiftBtn.classList.add('claimed');
        syncStatsUI();
    });

    function showMilestone(text) {
        milestoneBanner.textContent = text;
        milestoneBanner.classList.add('show');
        sfx.playPowerup();
        setTimeout(() => {
            milestoneBanner.classList.remove('show');
        }, 2200);
    }

    function syncStatsUI() {
        startBestEl.textContent = bestScore;
        startStarsEl.textContent = totalStars;
        hudStars.textContent = totalStars;
        shopStarsEl.textContent = `${totalStars} ★`;
        applyPreviewSkin();
    }
    syncStatsUI();

    function resize() {
        const rect = wrapper.getBoundingClientRect();
        const cssW = rect.width || window.innerWidth || 400;
        const cssH = rect.height || window.innerHeight || 700;
        viewScale = Math.max(0.8, Math.min(2.4, Math.min(cssW / 390, cssH / 760)));
        width = cssW / viewScale;
        height = cssH / viewScale;
        dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        ctx.setTransform(dpr * viewScale, 0, 0, dpr * viewScale, 0, 0);
        spriteScale = Math.min(4, Math.max(2, Math.ceil(dpr * viewScale)));
        sprites = {};
    }
    function onResize() {
        resize();
        seedBackground();
        if (state === 'PLAYING') togglePause();
    }
    window.addEventListener('resize', onResize);
    resize();

    // Controls
    const keys = { left: false, right: false };
    window.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
            if (state === 'PLAYING' || state === 'PAUSED') togglePause();
        }
    });
    window.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    });

    function updatePointerInput(clientX) {
        if (state !== 'PLAYING') return;
        const rect = canvas.getBoundingClientRect();
        const relX = clientX - rect.left;
        keys.left = relX < rect.width / 2;
        keys.right = relX >= rect.width / 2;
    }

    canvas.addEventListener('touchstart', (e) => {
        if (e.touches.length > 0) updatePointerInput(e.touches[0].clientX);
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
        if (e.touches.length > 0) updatePointerInput(e.touches[0].clientX);
    }, { passive: true });
    function touchRelease(e) {
        if (e.touches && e.touches.length > 0) { updatePointerInput(e.touches[0].clientX); return; }
        keys.left = false;
        keys.right = false;
    }
    canvas.addEventListener('touchend', touchRelease, { passive: true });
    canvas.addEventListener('touchcancel', touchRelease, { passive: true });

    let mouseDown = false;
    canvas.addEventListener('mousedown', (e) => {
        mouseDown = true;
        updatePointerInput(e.clientX);
    });
    window.addEventListener('mousemove', (e) => {
        if (mouseDown) updatePointerInput(e.clientX);
    });
    window.addEventListener('mouseup', () => {
        mouseDown = false;
        keys.left = false;
        keys.right = false;
    });

    // Auto-pause when the tab/app goes to background, re-lock screen on return
    function pauseIfActive() {
        if (state === 'PLAYING') togglePause();
        else if (state === 'COUNT') {
            state = 'PAUSED';
            countEl.classList.remove('show');
            pauseScreen.classList.remove('hidden');
        }
        flushSave();
    }
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) pauseIfActive();
        else if (state === 'PLAYING') lockScreen();
    });
    window.addEventListener('pagehide', pauseIfActive);
    window.addEventListener('blur', () => { if (state === 'PLAYING') pauseIfActive(); });

    // Player
    const player = {
        x: 0,
        y: 0,
        r: 22,
        vx: 0,
        vy: 0,
        scaleX: 1,
        scaleY: 1,
        facing: 1,
        hasShield: false,
        magnetTimer: 0,
        boostTimer: 0,
        trail: [],
        reset() {
            this.x = width / 2;
            this.y = height - 140;
            this.vx = 0;
            this.vy = -12.5;
            this.scaleX = 1;
            this.scaleY = 1;
            this.hasShield = false;
            this.magnetTimer = 0;
            this.boostTimer = 0;
            this.trail = [];
        }
    };

    let platforms = [];
    let collectibles = [];
    let hazards = [];
    let particles = [];
    let floatingTexts = [];
    let bgClouds = [];
    let bgStars = [];

    function seedBackground() {
        bgClouds = [];
        bgStars = [];
        for (let i = 0; i < 9; i++) {
            const depth = Math.random();
            bgClouds.push({
                x: Math.random() * width,
                y: Math.random() * height,
                size: 28 + depth * 44,
                speed: 0.08 + depth * 0.3,
                alpha: 0.28 + depth * 0.42,
                depth
            });
        }
        for (let i = 0; i < 40; i++) {
            bgStars.push({
                x: Math.random() * width,
                y: Math.random() * height,
                r: 1.4 + Math.random() * 1.8,
                twinkle: Math.random() * Math.PI * 2
            });
        }
    }
    seedBackground();

    function addFloatingText(x, y, text, color = '#ffffff') {
        floatingTexts.push({ x, y, text, color, life: 1, vy: -1.4 });
    }

    function spawnParticles(x, y, color, count) {
        if (particles.length > 140) return;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1.5 + Math.random() * 3.8;
            particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                r: 3 + Math.random() * 4,
                color,
                life: 1
            });
        }
    }

    function createPlatform(y, forceNormal) {
        const platW = 78;
        const platH = 18;
        const x = 16 + Math.random() * Math.max(10, width - platW - 32);
        let type = 'normal';

        if (!forceNormal) {
            const rand = Math.random();
            const difficulty = Math.min(score / 4000, 0.5);
            if (rand < 0.15) type = 'spring';
            else if (rand < 0.15 + difficulty * 0.55) type = 'moving';
            else if (score > 500 && rand < 0.15 + difficulty) type = 'fragile';
        }

        platforms.push({
            x, y, w: platW, h: platH,
            type,
            vx: type === 'moving' ? (Math.random() < 0.5 ? 2.2 : -2.2) : 0,
            bounceAnim: 0,
            broken: false
        });

        // Items or Little Storm Hazard
        if (!forceNormal && type !== 'fragile') {
            const itemRand = Math.random();
            if (itemRand < 0.28) {
                collectibles.push({
                    x: x + platW / 2,
                    y: y - 28,
                    r: 11,
                    kind: 'star',
                    angle: Math.random() * Math.PI * 2,
                    collected: false
                });
            } else if (itemRand < 0.325) {
                const kinds = ['shield', 'rocket', 'magnet'];
                collectibles.push({
                    x: x + platW / 2,
                    y: y - 30,
                    r: 13,
                    kind: kinds[Math.floor(Math.random() * kinds.length)],
                    angle: 0,
                    collected: false
                });
            } else if (score > 800 && itemRand > 0.91) {
                hazards.push({
                    x: Math.random() * (width - 60) + 30,
                    y: y - 42,
                    r: 18,
                    vx: Math.random() < 0.5 ? 1.4 : -1.4,
                    defeated: false
                });
            }
        }
    }

    function initGame() {
        resize();
        score = 0;
        nextMilestone = 1000;
        starCombo = 0;
        comboTimer = 0;
        shakeTimer = 0;
        shownScore = 0;
        runStars = 0;
        hudScore.textContent = '0';
        hudStars.textContent = totalStars;
        comboBadge.classList.remove('active');
        buffShield.classList.remove('visible');
        buffMagnet.classList.remove('visible');
        milestoneBanner.classList.remove('show');
        platforms = [];
        collectibles = [];
        hazards = [];
        particles = [];
        floatingTexts = [];
        keys.left = false;
        keys.right = false;
        player.reset();

        platforms.push({
            x: width / 2 - 48,
            y: height - 95,
            w: 96,
            h: 18,
            type: 'normal',
            vx: 0,
            bounceAnim: 0,
            broken: false
        });

        let currentY = height - 180;
        while (currentY > -100) {
            createPlatform(currentY, currentY > height - 300);
            currentY -= 84;
        }
    }

    function update() {
        bgClouds.forEach(c => {
            c.x += c.speed;
            if (c.x - c.size * 1.3 > width) c.x = -c.size * 1.3;
        });
        bgStars.forEach(s => s.twinkle += 0.04);

        if (state !== 'PLAYING') return;

        if (shakeTimer > 0) shakeTimer--;

        // Update Buff Indicators
        buffShield.classList.toggle('visible', player.hasShield);
        if (player.magnetTimer > 0) {
            player.magnetTimer--;
            buffMagnet.classList.add('visible');
        } else {
            buffMagnet.classList.remove('visible');
        }

        // Combo Timer
        if (comboTimer > 0) {
            comboTimer--;
            if (comboTimer === 0) {
                starCombo = 0;
                comboBadge.classList.remove('active');
            }
        }

        // Horizontal Movement
        const accel = 0.88;
        const friction = 0.86;
        const maxSpeed = 7.8;

        if (keys.left) {
            player.vx -= accel;
            player.facing = -1;
        }
        if (keys.right) {
            player.vx += accel;
            player.facing = 1;
        }
        player.vx *= friction;
        if (Math.abs(player.vx) > maxSpeed) {
            player.vx = Math.sign(player.vx) * maxSpeed;
        }
        player.x += player.vx;

        if (player.x < -player.r) player.x = width + player.r;
        if (player.x > width + player.r) player.x = -player.r;

        // Rocket Boost vs Gravity
        if (player.boostTimer > 0) {
            player.boostTimer--;
            player.vy = -21;
            player.scaleX = 0.82;
            player.scaleY = 1.25;
            if (player.boostTimer % 2 === 0) {
                spawnParticles(player.x, player.y + player.r, '#ff9f1c', 2);
            }
        } else {
            player.vy += 0.44;
        }

        player.y += player.vy;

        player.trail.push({ x: player.x, y: player.y });
        if (player.trail.length > 7) player.trail.shift();

        player.scaleX += (1 - player.scaleX) * 0.18;
        player.scaleY += (1 - player.scaleY) * 0.18;

        // Platforms
        platforms.forEach(p => {
            if (p.broken) return;
            if (p.type === 'moving') {
                p.x += p.vx;
                if (p.x <= 10 || p.x + p.w >= width - 10) p.vx *= -1;
            }
            if (p.bounceAnim > 0) p.bounceAnim *= 0.85;

            if (player.vy > 0 && player.boostTimer <= 0) {
                const footY = player.y + player.r;
                const prevFootY = footY - player.vy;
                if (
                    player.x + player.r * 0.65 > p.x &&
                    player.x - player.r * 0.65 < p.x + p.w &&
                    prevFootY <= p.y + 10 &&
                    footY >= p.y
                ) {
                    if (p.type === 'fragile') {
                        p.broken = true;
                        player.vy = -11.5;
                        sfx.playJump(false);
                        vibrate(10);
                        spawnParticles(p.x + p.w / 2, p.y, '#e2e8f0', 12);
                    } else {
                        const isSpring = p.type === 'spring';
                        player.vy = isSpring ? -19.8 : -12.8;
                        player.scaleX = 1.32;
                        player.scaleY = 0.72;
                        p.bounceAnim = 8;
                        sfx.playJump(isSpring);
                        vibrate(isSpring ? 22 : 8);
                        spawnParticles(player.x, p.y, isSpring ? '#ff6b8b' : '#ffffff', isSpring ? 14 : 8);
                    }
                }
            }
        });

        // Storm Cloud Hazards
        hazards.forEach(h => {
            if (h.defeated) return;
            h.x += h.vx;
            if (h.x < 24 || h.x > width - 24) h.vx *= -1;

            const dx = player.x - h.x;
            const dy = player.y - h.y;
            const dist = Math.hypot(dx, dy);

            if (dist < player.r + h.r - 2) {
                if (player.boostTimer > 0 || (player.vy > 0 && player.y < h.y - 4)) {
                    h.defeated = true;
                    if (player.boostTimer <= 0) player.vy = -14;
                    score += 100;
                    paintScore();
                    sfx.playJump(true);
                    vibrate(25);
                    spawnParticles(h.x, h.y, '#94a3b8', 15);
                    addFloatingText(h.x, h.y - 10, 'POOF! +100', '#ffffff');
                } else if (player.hasShield) {
                    h.defeated = true;
                    player.hasShield = false;
                    shakeTimer = 10;
                    sfx.playShieldSave();
                    vibrate(35);
                    spawnParticles(h.x, h.y, '#4cc9f0', 18);
                    addFloatingText(player.x, player.y - 15, 'SHIELD BLOCK!', '#4cc9f0');
                } else {
                    shakeTimer = 15;
                    sfx.playBonk();
                    vibrate(60);
                    triggerGameOver('Zapped by a Storm Puff!');
                }
            }
        });

        // Collectibles & Magnet Pull
        collectibles.forEach(item => {
            item.angle += 0.06;
            if (!item.collected) {
                const dx = player.x - item.x;
                const dy = player.y - item.y;
                const dist = Math.hypot(dx, dy);

                if (item.kind === 'star' && player.magnetTimer > 0 && dist < 190) {
                    item.x += (dx / dist) * 6.5;
                    item.y += (dy / dist) * 6.5;
                }

                if (dist < player.r + item.r + 6) {
                    item.collected = true;
                    if (item.kind === 'star') {
                        starCombo++;
                        comboTimer = 190;
                        const bonus = 50 * Math.min(starCombo, 5);
                        score += bonus;
                        totalStars += 1;
                        runStars++;
                        starsDirty = true;
                        paintScore();
                        hudStars.textContent = totalStars;
                        sfx.playStar(starCombo);
                        vibrate(12);
                        spawnParticles(item.x, item.y, '#ffd166', 12);
                        addFloatingText(item.x, item.y - 10, `+${bonus}`, '#ffd166');

                        if (starCombo >= 2) {
                            comboBadge.textContent = `Combo x${Math.min(starCombo, 5)}!`;
                            comboBadge.classList.add('active');
                        }
                    } else if (item.kind === 'shield') {
                        player.hasShield = true;
                        sfx.playPowerup();
                        vibrate(20);
                        spawnParticles(item.x, item.y, '#4cc9f0', 15);
                        addFloatingText(item.x, item.y - 10, 'SHIELD!', '#4cc9f0');
                    } else if (item.kind === 'rocket') {
                        player.boostTimer = 75;
                        shakeTimer = 14;
                        sfx.playPowerup();
                        vibrate(30);
                        spawnParticles(item.x, item.y, '#ff9f1c', 18);
                        addFloatingText(item.x, item.y - 10, 'ROCKET BOOST!', '#ff9f1c');
                    } else if (item.kind === 'magnet') {
                        player.magnetTimer = 420;
                        sfx.playPowerup();
                        vibrate(20);
                        spawnParticles(item.x, item.y, '#f72585', 15);
                        addFloatingText(item.x, item.y - 10, 'STAR MAGNET!', '#ff758f');
                    }
                }
            }
        });

        // Camera Scroll
        const cameraThreshold = height * 0.42;
        if (player.y < cameraThreshold) {
            const diff = cameraThreshold - player.y;
            player.y = cameraThreshold;

            score += Math.floor(diff * 0.25);
            paintScore();

            if (score >= nextMilestone) {
                showMilestone(`🎉 ${nextMilestone.toLocaleString()} pts Reached!`);
                spawnParticles(width / 2, 120, '#ffd166', 24);
                nextMilestone += 1000;
            }

            platforms.forEach(p => p.y += diff);
            collectibles.forEach(c => c.y += diff);
            hazards.forEach(h => h.y += diff);
            particles.forEach(pt => pt.y += diff);
            floatingTexts.forEach(ft => ft.y += diff);
            player.trail.forEach(tr => tr.y += diff);
            bgClouds.forEach(c => {
                c.y += diff * (0.1 + 0.3 * c.depth);
                if (c.y > height + 50) {
                    c.y = -50;
                    c.x = Math.random() * width;
                }
            });

            platforms = platforms.filter(p => p.y < height + 40 && !p.broken);
            collectibles = collectibles.filter(c => c.y < height + 40 && !c.collected);
            hazards = hazards.filter(h => h.y < height + 40 && !h.defeated);

            let highestY = height;
            platforms.forEach(p => {
                if (p.y < highestY) highestY = p.y;
            });

            while (highestY > 40) {
                const gap = 75 + Math.random() * 25;
                highestY -= gap;
                createPlatform(highestY, false);
            }
        }

        particles.forEach(pt => {
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.life -= 0.035;
        });
        particles = particles.filter(pt => pt.life > 0);

        floatingTexts.forEach(ft => {
            ft.y += ft.vy;
            ft.life -= 0.025;
        });
        floatingTexts = floatingTexts.filter(ft => ft.life > 0);

        // Fall Check
        if (player.y - player.r > height) {
            if (player.hasShield) {
                player.hasShield = false;
                player.y = height - 40;
                player.vy = -21;
                shakeTimer = 12;
                sfx.playShieldSave();
                vibrate(35);
                spawnParticles(player.x, height - 20, '#4cc9f0', 22);
                addFloatingText(player.x, height - 60, 'SHIELD SAVED!', '#4cc9f0');
            } else {
                vibrate(60);
                triggerGameOver('Oops! Fell Down');
            }
        }
    }

    /* ===================== Rendering (pre-rendered sprites => smooth, low CPU) ===================== */
    function mkSprite(w, h, fn) {
        const k = spriteScale;
        const c = document.createElement('canvas');
        c.width = Math.ceil(w * k);
        c.height = Math.ceil(h * k);
        const g = c.getContext('2d');
        g.scale(k, k);
        fn(g, w, h);
        return { c, w, h };
    }
    function sprite(key, w, h, fn) {
        return sprites[key] || (sprites[key] = mkSprite(w, h, fn));
    }

    function lerpColor(hex1, hex2, t) {
        const c1 = parseInt(hex1.slice(1), 16);
        const c2 = parseInt(hex2.slice(1), 16);
        const r = Math.round(((c1 >> 16) & 255) + (((c2 >> 16) & 255) - ((c1 >> 16) & 255)) * t);
        const g = Math.round(((c1 >> 8) & 255) + (((c2 >> 8) & 255) - ((c1 >> 8) & 255)) * t);
        const b = Math.round((c1 & 255) + ((c2 & 255) - (c1 & 255)) * t);
        return `rgb(${r}, ${g}, ${b})`;
    }

    function roundRect(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y);
        c.lineTo(x + w - r, y);
        c.quadraticCurveTo(x + w, y, x + w, y + r);
        c.lineTo(x + w, y + h - r);
        c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        c.lineTo(x + r, y + h);
        c.quadraticCurveTo(x, y + h, x, y + h - r);
        c.lineTo(x, y + r);
        c.quadraticCurveTo(x, y, x + r, y);
        c.closePath();
    }

    function drawStar(c, cx, cy, spikes, outerR, innerR, fill, stroke) {
        let rot = Math.PI / 2 * 3;
        const step = Math.PI / spikes;
        c.beginPath();
        c.moveTo(cx, cy - outerR);
        for (let i = 0; i < spikes; i++) {
            c.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
            rot += step;
            c.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
            rot += step;
        }
        c.closePath();
        c.fillStyle = fill;
        c.fill();
        c.lineWidth = 1.5;
        c.lineJoin = 'round';
        c.strokeStyle = stroke;
        c.stroke();
    }

    /* ---- sprites ---- */
    const PAD_T = 12, PAD_B = 10;

    function cloudSprite() {
        return sprite('cloud', 160, 90, (g) => {
            g.fillStyle = '#ffffff';
            g.beginPath();
            g.arc(48, 58, 26, 0, 7); g.arc(82, 42, 34, 0, 7); g.arc(116, 56, 28, 0, 7); g.arc(80, 64, 26, 0, 7);
            g.fill();
            g.globalCompositeOperation = 'source-atop';
            const gr = g.createLinearGradient(0, 20, 0, 90);
            gr.addColorStop(0, 'rgba(255,255,255,0)');
            gr.addColorStop(1, 'rgba(150,185,230,0.55)');
            g.fillStyle = gr;
            g.fillRect(0, 0, 160, 90);
        });
    }

    function platformSprite(type, w, h) {
        return sprite('p_' + type + '_' + w, w, h + PAD_T + PAD_B, (g) => {
            g.translate(0, PAD_T);
            g.fillStyle = 'rgba(40, 60, 100, 0.13)';
            roundRect(g, 3, 7, w - 6, h, 10); g.fill();
            const gr = g.createLinearGradient(0, 0, 0, h);
            if (type === 'moving') { gr.addColorStop(0, '#fff3f6'); gr.addColorStop(1, '#ffc2d1'); }
            else if (type === 'fragile') { gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(214,224,238,0.8)'); }
            else { gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#dff0ff'); }
            g.fillStyle = gr;
            roundRect(g, 0, 0, w, h, 10); g.fill();
            g.fillStyle = 'rgba(255,255,255,0.95)';
            roundRect(g, 6, 2, w - 12, 4, 2); g.fill();
            if (type === 'fragile') {
                g.setLineDash([5, 4]); g.strokeStyle = '#94a3b8'; g.lineWidth = 1.5;
                roundRect(g, 1, 1, w - 2, h - 2, 9); g.stroke(); g.setLineDash([]);
                g.beginPath(); g.moveTo(w * 0.42, 1); g.lineTo(w * 0.48, h * 0.5); g.lineTo(w * 0.4, h - 1);
                g.moveTo(w * 0.68, 1); g.lineTo(w * 0.62, h * 0.45); g.stroke();
            } else {
                g.fillStyle = type === 'moving' ? '#ff9db5' : '#b9d8f2';
                roundRect(g, 4, h - 5, w - 8, 4, 2); g.fill();
            }
            if (type === 'moving') {
                g.fillStyle = '#ff7a9c';
                g.beginPath(); g.moveTo(10, h / 2); g.lineTo(16, h / 2 - 4); g.lineTo(16, h / 2 + 4); g.fill();
                g.beginPath(); g.moveTo(w - 10, h / 2); g.lineTo(w - 16, h / 2 - 4); g.lineTo(w - 16, h / 2 + 4); g.fill();
            }
            if (type === 'spring') {
                g.fillStyle = '#ff8fa3';
                roundRect(g, w / 2 - 8, -4, 16, 5, 2); g.fill();
                g.fillStyle = '#ff4d6d';
                roundRect(g, w / 2 - 15, -10, 30, 8, 4); g.fill();
                g.fillStyle = 'rgba(255,255,255,0.55)';
                roundRect(g, w / 2 - 11, -9, 18, 2.5, 1.2); g.fill();
            }
        });
    }

    function mochiSprite(skin) {
        return sprite('mochi_' + skin.id, 80, 90, (g) => {
            g.translate(40, 50);
            const gr = g.createRadialGradient(-6, -8, 4, 0, 0, 26);
            gr.addColorStop(0, skin.top); gr.addColorStop(0.72, skin.mid); gr.addColorStop(1, skin.bot);
            g.fillStyle = gr;
            g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
            g.strokeStyle = 'rgba(0,0,0,0.06)'; g.lineWidth = 2;
            g.beginPath(); g.arc(0, 0, 21, 0, 7); g.stroke();
            g.fillStyle = skin.ear;
            g.beginPath();
            g.ellipse(-13, -17, 5, 8, -0.35, 0, 7);
            g.ellipse(13, -17, 5, 8, 0.35, 0, 7);
            g.fill();
            g.fillStyle = 'rgba(255,255,255,0.55)';
            g.beginPath(); g.ellipse(-9, -12, 6, 3.4, -0.6, 0, 7); g.fill();
            if (skin.crown) {
                g.fillStyle = '#ffb703';
                g.beginPath();
                g.moveTo(-9, -20); g.lineTo(-6, -31); g.lineTo(0, -24); g.lineTo(6, -31); g.lineTo(9, -20);
                g.closePath(); g.fill();
                g.fillStyle = '#ff4d6d';
                g.beginPath(); g.arc(0, -22, 2, 0, 7); g.fill();
            }
        });
    }

    function itemSprite(kind) {
        return sprite('item_' + kind, 48, 48, (g) => {
            g.translate(24, 24);
            if (kind === 'star') {
                const gl = g.createRadialGradient(0, 0, 4, 0, 0, 22);
                gl.addColorStop(0, 'rgba(255,214,102,0.6)'); gl.addColorStop(1, 'rgba(255,214,102,0)');
                g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
                drawStar(g, 0, 0, 5, 12, 5.6, '#ffd166', '#f59e0b');
                g.fillStyle = 'rgba(255,255,255,0.7)';
                g.beginPath(); g.arc(-3, -4, 2.2, 0, 7); g.fill();
                return;
            }
            const col = kind === 'shield' ? '#4cc9f0' : kind === 'rocket' ? '#ff9f1c' : '#f72585';
            g.fillStyle = 'rgba(255,255,255,0.95)';
            g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
            g.strokeStyle = col; g.lineWidth = 3;
            g.beginPath(); g.arc(0, 0, 17, 0, 7); g.stroke();
            g.fillStyle = col;
            if (kind === 'shield') {
                g.beginPath(); g.moveTo(0, -9); g.lineTo(8, -6); g.lineTo(7, 3); g.quadraticCurveTo(0, 11, 0, 11);
                g.quadraticCurveTo(0, 11, -7, 3); g.lineTo(-8, -6); g.closePath(); g.fill();
            } else if (kind === 'rocket') {
                g.beginPath(); g.moveTo(0, -11); g.quadraticCurveTo(7, -4, 5, 5); g.lineTo(-5, 5); g.quadraticCurveTo(-7, -4, 0, -11); g.fill();
                g.fillStyle = '#ff4d6d';
                g.beginPath(); g.moveTo(-5, 3); g.lineTo(-9, 8); g.lineTo(-4, 6); g.fill();
                g.beginPath(); g.moveTo(5, 3); g.lineTo(9, 8); g.lineTo(4, 6); g.fill();
                g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -3, 2.4, 0, 7); g.fill();
            } else {
                g.strokeStyle = col; g.lineWidth = 4.5; g.lineCap = 'round';
                g.beginPath(); g.arc(0, -1, 7, 0, Math.PI, false); g.stroke();
                g.fillStyle = '#ffffff'; g.strokeStyle = '#d3dde8'; g.lineWidth = 1;
                g.fillRect(-9.2, -2, 4.4, 6); g.fillRect(4.8, -2, 4.4, 6);
            }
        });
    }

    function stormSprite() {
        return sprite('storm', 72, 60, (g) => {
            g.translate(36, 32);
            const gr = g.createLinearGradient(0, -20, 0, 22);
            gr.addColorStop(0, '#64748b'); gr.addColorStop(1, '#3b4658');
            g.fillStyle = gr;
            g.beginPath();
            g.arc(0, -2, 19, 0, 7); g.arc(-14, 4, 14, 0, 7); g.arc(14, 4, 14, 0, 7); g.arc(0, 8, 14, 0, 7);
            g.fill();
            g.fillStyle = 'rgba(255,255,255,0.14)';
            g.beginPath(); g.ellipse(-6, -11, 9, 4, -0.3, 0, 7); g.fill();
            g.fillStyle = '#ffd166';
            g.beginPath(); g.arc(-6, 0, 3, 0, 7); g.arc(6, 0, 3, 0, 7); g.fill();
            g.fillStyle = '#1e293b';
            g.beginPath(); g.arc(-6, 0.5, 1.3, 0, 7); g.arc(6, 0.5, 1.3, 0, 7); g.fill();
            g.strokeStyle = '#1e293b'; g.lineWidth = 2.4; g.lineCap = 'round';
            g.beginPath(); g.moveTo(-11, -7); g.lineTo(-3, -3.5); g.moveTo(11, -7); g.lineTo(3, -3.5); g.stroke();
            g.lineWidth = 2;
            g.beginPath(); g.arc(0, 11, 4, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
        });
    }

    function sunSprite() {
        return sprite('sun', 140, 140, (g) => {
            g.translate(70, 70);
            const gl = g.createRadialGradient(0, 0, 10, 0, 0, 68);
            gl.addColorStop(0, 'rgba(255,244,180,0.95)'); gl.addColorStop(0.35, 'rgba(255,225,140,0.5)'); gl.addColorStop(1, 'rgba(255,225,140,0)');
            g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 68, 0, 7); g.fill();
            g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
        });
    }
    function moonSprite() {
        return sprite('moon', 120, 120, (g) => {
            g.translate(60, 60);
            const gl = g.createRadialGradient(0, 0, 8, 0, 0, 58);
            gl.addColorStop(0, 'rgba(210,220,255,0.55)'); gl.addColorStop(1, 'rgba(210,220,255,0)');
            g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 58, 0, 7); g.fill();
            g.fillStyle = '#f3f4ff'; g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill();
            g.fillStyle = 'rgba(160,170,210,0.35)';
            g.beginPath(); g.arc(-5, -4, 4, 0, 7); g.arc(6, 5, 3, 0, 7); g.arc(4, -8, 2, 0, 7); g.fill();
        });
    }

    /* ---- sky (gradient cached per 1% of progress) ---- */
    let skyKey = -1, skyGrad = null, skyH = 0;
    function drawDynamicSky() {
        const progress = Math.min(score / 6500, 1);
        const q = Math.round(progress * 100);
        if (q !== skyKey || !skyGrad || skyH !== height) {
            skyKey = q; skyH = height;
            const t0 = q / 100;
            skyGrad = ctx.createLinearGradient(0, 0, 0, height);
            if (t0 < 0.5) {
                const t = t0 * 2;
                skyGrad.addColorStop(0, lerpColor('#7fd3f7', '#7b68ee', t));
                skyGrad.addColorStop(1, lerpColor('#e8f9ff', '#ffb5a7', t));
            } else {
                const t = (t0 - 0.5) * 2;
                skyGrad.addColorStop(0, lerpColor('#7b68ee', '#14153a', t));
                skyGrad.addColorStop(1, lerpColor('#ffb5a7', '#3c3b6e', t));
            }
        }
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, width, height);

        const sunA = 1 - Math.min(progress * 1.8, 1);
        if (sunA > 0.02) {
            ctx.globalAlpha = sunA;
            const s = sunSprite();
            ctx.drawImage(s.c, width * 0.74 - 70, height * 0.1 - 70, 140, 140);
            ctx.globalAlpha = 1;
        }
        if (progress > 0.3) {
            const starAlpha = Math.min((progress - 0.3) * 1.6, 0.9);
            ctx.fillStyle = '#ffffff';
            for (let i = 0; i < bgStars.length; i++) {
                const s = bgStars[i];
                ctx.globalAlpha = starAlpha * (0.45 + 0.55 * Math.sin(s.twinkle));
                ctx.fillRect(s.x - s.r * 0.5, s.y - s.r * 0.5, s.r, s.r);
            }
            const m = moonSprite();
            ctx.globalAlpha = Math.min((progress - 0.3) * 1.5, 1);
            ctx.drawImage(m.c, width * 0.24 - 60, height * 0.12 - 60, 120, 120);
            ctx.globalAlpha = 1;
        }
    }

    function draw() {
        ctx.save();
        if (shakeTimer > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);

        drawDynamicSky();

        // Parallax clouds
        const cs = cloudSprite();
        for (let i = 0; i < bgClouds.length; i++) {
            const c = bgClouds[i];
            const w = c.size * 2.6;
            ctx.globalAlpha = c.alpha;
            ctx.drawImage(cs.c, c.x - w / 2, c.y - w * 0.28, w, w * 0.5625);
        }
        ctx.globalAlpha = 1;

        if (state === 'START') { ctx.restore(); return; }

        // Platforms
        for (let i = 0; i < platforms.length; i++) {
            const p = platforms[i];
            if (p.broken) continue;
            const sp = platformSprite(p.type, p.w, p.h);
            ctx.drawImage(sp.c, p.x, p.y + p.bounceAnim - PAD_T, sp.w, sp.h);
        }

        // Storm puffs
        const ss = stormSprite();
        for (let i = 0; i < hazards.length; i++) {
            const h = hazards[i];
            if (h.defeated) continue;
            const bob = Math.sin(frameN * 0.08 + h.x * 0.05) * 2.5;
            ctx.drawImage(ss.c, h.x - 36, h.y - 32 + bob, 72, 60);
        }

        // Collectibles
        for (let i = 0; i < collectibles.length; i++) {
            const item = collectibles[i];
            if (item.collected) continue;
            const sp = itemSprite(item.kind);
            const fy = item.y + Math.sin(item.angle) * 4;
            if (item.kind === 'star') {
                const sc = 1 + Math.sin(item.angle * 1.3) * 0.08;
                ctx.save();
                ctx.translate(item.x, fy);
                ctx.rotate(Math.sin(item.angle * 0.5) * 0.2);
                ctx.scale(sc, sc);
                ctx.drawImage(sp.c, -24, -24, 48, 48);
                ctx.restore();
            } else {
                ctx.drawImage(sp.c, item.x - 24, fy - 24, 48, 48);
            }
        }

        // Particles
        for (let i = 0; i < particles.length; i++) {
            const pt = particles[i];
            ctx.globalAlpha = pt.life;
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.r * (0.4 + pt.life * 0.6), 0, 6.2832);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Motion trail
        const skin = getActiveSkin();
        ctx.fillStyle = player.boostTimer > 0 ? '#ff9f1c' : skin.mid;
        for (let i = 0; i < player.trail.length; i++) {
            ctx.globalAlpha = (i / player.trail.length) * 0.16;
            ctx.beginPath();
            ctx.arc(player.trail[i].x, player.trail[i].y, player.r * 0.85, 0, 6.2832);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Mochi
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.scale(player.scaleX, player.scaleY);
        const ms = mochiSprite(skin);
        ctx.drawImage(ms.c, -40, -50, 80, 90);

        const lookX = player.facing * 2.5;
        const blink = (frameN % 210) < 6;
        ctx.fillStyle = 'rgba(255, 107, 139, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-11 + lookX, 3, 4, 2.2, 0, 0, 6.2832);
        ctx.ellipse(11 + lookX, 3, 4, 2.2, 0, 0, 6.2832);
        ctx.fill();
        ctx.fillStyle = '#2d3436';
        ctx.strokeStyle = '#2d3436';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        if (blink) {
            ctx.beginPath();
            ctx.moveTo(-9.5 + lookX, -2); ctx.lineTo(-4.5 + lookX, -2);
            ctx.moveTo(4.5 + lookX, -2); ctx.lineTo(9.5 + lookX, -2);
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.arc(-7 + lookX, -2, 2.9, 0, 6.2832);
            ctx.arc(7 + lookX, -2, 2.9, 0, 6.2832);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(-7.9 + lookX, -3.1, 1.05, 0, 6.2832);
            ctx.arc(6.1 + lookX, -3.1, 1.05, 0, 6.2832);
            ctx.fill();
        }
        ctx.beginPath();
        if (player.vy < -9) ctx.ellipse(lookX, 4.5, 2.6, 3, 0, 0, 6.2832);
        else ctx.arc(lookX, 2, 3.5, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();

        if (player.hasShield) {
            ctx.strokeStyle = 'rgba(76, 201, 240, 0.9)';
            ctx.fillStyle = 'rgba(76, 201, 240, 0.18)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, player.r + 8, 0, 6.2832);
            ctx.fill();
            ctx.stroke();
        }
        if (player.magnetTimer > 0) {
            ctx.strokeStyle = 'rgba(247, 37, 133, 0.4)';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, player.r + 14, 0, 6.2832);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.restore();

        // Floating texts
        if (floatingTexts.length) {
            ctx.font = '900 16px system-ui, -apple-system, sans-serif';
            ctx.textAlign = 'center';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 4;
            for (let i = 0; i < floatingTexts.length; i++) {
                const ft = floatingTexts[i];
                ctx.globalAlpha = ft.life;
                ctx.strokeStyle = 'rgba(45,52,54,0.85)';
                ctx.strokeText(ft.text, ft.x, ft.y);
                ctx.fillStyle = ft.color;
                ctx.fillText(ft.text, ft.x, ft.y);
            }
            ctx.globalAlpha = 1;
        }
        ctx.restore();
    }

    // Skins Shop Logic
    function renderShop() {
        shopStarsEl.textContent = `${totalStars} ★`;
        skinsGrid.innerHTML = '';

        SKINS.forEach(skin => {
            const isUnlocked = unlockedSkins.includes(skin.id);
            const isSelected = selectedSkinId === skin.id;

            const card = document.createElement('div');
            card.className = `skin-card ${isSelected ? 'selected' : ''}`;

            const dot = document.createElement('div');
            dot.className = 'skin-dot';
            dot.style.background = `radial-gradient(circle at 30% 30%, ${skin.top}, ${skin.bot})`;

            const name = document.createElement('div');
            name.className = 'skin-name';
            name.textContent = skin.name;

            const status = document.createElement('div');
            status.className = 'skin-status';
            if (isSelected) status.textContent = 'Equipped';
            else if (isUnlocked) status.textContent = 'Select';
            else status.textContent = `★ ${skin.cost}`;

            card.appendChild(dot);
            card.appendChild(name);
            card.appendChild(status);

            card.addEventListener('click', () => {
                if (isUnlocked) {
                    selectedSkinId = skin.id;
                    storage.set('mochi_skin', selectedSkinId);
                    sfx.playStar(1);
                    vibrate(12);
                    syncStatsUI();
                    renderShop();
                } else if (totalStars >= skin.cost) {
                    totalStars -= skin.cost;
                    unlockedSkins.push(skin.id);
                    selectedSkinId = skin.id;
                    storage.set('mochi_stars', totalStars);
                    storage.set('mochi_unlocked', JSON.stringify(unlockedSkins));
                    storage.set('mochi_skin', selectedSkinId);
                    sfx.playPowerup();
                    vibrate(25);
                    syncStatsUI();
                    renderShop();
                } else {
                    sfx.playBonk();
                    vibrate(40);
                    shopStarsEl.style.transform = 'scale(1.15)';
                    setTimeout(() => shopStarsEl.style.transform = 'scale(1)', 180);
                }
            });

            skinsGrid.appendChild(card);
        });
    }

    function openShop(from) {
        prevScreen = from;
        startScreen.classList.add('hidden');
        gameoverScreen.classList.add('hidden');
        renderShop();
        openSub(shopScreen);
    }

    // Pure UI close (history handled by caller)
    function closeShop() {
        shopScreen.classList.add('hidden');
        if (prevScreen === 'GAMEOVER') gameoverScreen.classList.remove('hidden');
        else startScreen.classList.remove('hidden');
    }

    // Navigation & State Transitions
    function startGame(e) {
        if (e && e.preventDefault) e.preventDefault();
        sfx.init();
        sfx.startBGM();
        requestPersistentStorage();
        lockScreen();
        ads.maybePopunder();
        vibrate(15);
        initGame();
        state = 'PLAYING';

        [menuScreen, howtoScreen, legalScreen, shopScreen, startScreen, gameoverScreen, pauseScreen].forEach(el => el.classList.add('hidden'));
        consentBar.classList.add('hidden');

        // keep exactly one history entry for the "game" so Android Back pauses instead of leaving
        if (uiPushed) {
            uiPushed = false;
            if (!gamePushed) {
                try { history.replaceState({ g: 1 }, ''); } catch (err) {}
                gamePushed = true;
            } else {
                ignorePop++;
                history.back();
            }
        } else if (!gamePushed) {
            try { history.pushState({ g: 1 }, ''); } catch (err) {}
            gamePushed = true;
        }

        touchZones.style.display = 'flex';
        setTimeout(() => {
            if (state === 'PLAYING') touchZones.style.display = 'none';
        }, 3000);
    }

    function togglePause(e) {
        if (e && e.preventDefault) e.preventDefault();
        if (state === 'PLAYING') {
            state = 'PAUSED';
            keys.left = false;
            keys.right = false;
            unlockScreen();
            flushSave();
            pauseScreen.classList.remove('hidden');
        } else if (state === 'PAUSED') {
            resumeWithCountdown();
        }
    }

    function resumeWithCountdown() {
        pauseScreen.classList.add('hidden');
        state = 'COUNT';
        let n = 3;
        countEl.innerHTML = '<span>' + n + '</span>';
        countEl.classList.add('show');
        const tick = () => {
            if (state !== 'COUNT') { countEl.classList.remove('show'); return; }
            n--;
            if (n <= 0) {
                countEl.classList.remove('show');
                state = 'PLAYING';
                lockScreen();
            } else {
                countEl.innerHTML = '<span>' + n + '</span>';
                setTimeout(tick, 650);
            }
        };
        setTimeout(tick, 650);
    }

    function quitToHome(fromPop) {
        state = 'START';
        flushSave();
        countEl.classList.remove('show');
        unlockScreen();
        pauseScreen.classList.add('hidden');
        gameoverScreen.classList.add('hidden');
        touchZones.style.display = 'none';
        syncStatsUI();
        startScreen.classList.remove('hidden');
        if (fromPop !== true && gamePushed) {
            gamePushed = false;
            ignorePop++;
            history.back();
        }
    }

    function triggerGameOver(titleText) {
        state = 'GAMEOVER';
        unlockScreen();
        touchZones.style.display = 'none';
        comboBadge.classList.remove('active');
        buffShield.classList.remove('visible');
        buffMagnet.classList.remove('visible');
        sfx.playGameOver();

        gameoverTitle.textContent = titleText || 'Oops! Fell Down';

        flushSave();
        const isNewBest = score > bestScore;
        if (isNewBest) {
            bestScore = score;
            storage.set('mochi_best', bestScore);
            gameoverMsg.textContent = '🎉 New High Score! What an incredible flight!';
        } else {
            gameoverMsg.textContent = 'Great flight! Collect stars to unlock cute skins!';
        }

        endScoreEl.textContent = score;
        endBestEl.textContent = bestScore;
        endStarsEl.textContent = runStars;
        endBestEl.parentElement.classList.toggle('newbest', isNewBest);
        syncStatsUI();
        gameoverScreen.classList.remove('hidden');
    }

    startBtn.addEventListener('click', startGame);
    restartBtn.addEventListener('click', startGame);
    openShopBtn.addEventListener('click', () => openShop('START'));
    endShopBtn.addEventListener('click', () => openShop('GAMEOVER'));
    closeShopBtn.addEventListener('click', () => {
        closeShop();
        syncUiHistory();
    });
    quitBtn.addEventListener('click', () => quitToHome());

    pauseBtn.addEventListener('click', (e) => {
        if (state === 'PLAYING' || state === 'PAUSED') togglePause(e);
    });
    resumeBtn.addEventListener('click', togglePause);

    function toggleSound() {
        sfx.enabled = !sfx.enabled;
        storage.set('mochi_sound', sfx.enabled ? '1' : '0');
        syncToggles();
    }
    function syncToggles() {
        iconSoundOn.style.display = sfx.enabled ? 'block' : 'none';
        iconSoundOff.style.display = sfx.enabled ? 'none' : 'block';
        document.getElementById('sound-item').textContent = '🔊 Sound: ' + (sfx.enabled ? 'On' : 'Off');
        document.getElementById('vib-item').textContent = '📳 Vibration: ' + (vibOn ? 'On' : 'Off');
        document.getElementById('ver').textContent = CONFIG.gameName + ' v' + CONFIG.version;
    }
    soundBtn.addEventListener('click', (e) => {
        e.preventDefault();
        toggleSound();
    });
    syncToggles();

    // Fixed 60Hz logic step => same game speed on 60/90/120Hz screens, no speed-ups or slow-downs
    const STEP = 1000 / 60;
    let lastT = 0, acc = 0;
    function loop(t) {
        requestAnimationFrame(loop);
        if (!lastT) lastT = t;
        let dt = t - lastT;
        lastT = t;
        if (dt > 100) dt = 100;
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 4) { update(); acc -= STEP; n++; frameN++; }
        if (n === 4) acc = 0;
        if (n === 0 || state === 'PAUSED') return;
        if (state !== 'PLAYING' && state !== 'COUNT' && (frameN & 1)) return;
        draw();
    }

    initGame();
    requestAnimationFrame(loop);
});
