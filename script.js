// Data Configuration
const HABITS = [
    { id: 1, name: "Beber agua 2 L", icon: "💧" },
    { id: 2, name: "Ejercicio / Entrenar", icon: "🏋️" },
    { id: 3, name: "Dormir 8 h", icon: "🌙" },
    { id: 4, name: "Leer", icon: "📖" },
    { id: 5, name: "No azúcar", icon: "🍭🚫" },
    { id: 6, name: "No fumar", icon: "🚭" },
    { id: 7, name: "Caminar 10 000 pasos", icon: "👣" },
    { id: 8, name: "Trading", icon: "📈" },
    { id: 9, name: "Aprender polaco", icon: "🇵🇱" },
    { id: 10, name: "Escribir manifestaciones", icon: "✍️" },
    { id: 11, name: "No beber alcohol", icon: "🍷🚫" },
    { id: 12, name: "Ahorrar 5 000 €", icon: "💰" },
    { id: 13, name: "Skincare", icon: "🧴" },
    { id: 14, name: "Cepillar dientes", icon: "🪥" },
    { id: 15, name: "Higiene íntima", icon: "🚿" },
    { id: 16, name: "No morder uñas", icon: "💅🚫" },
    { id: 17, name: "No cenar 3 horas antes de dormir", icon: "🍽️⏰" },
    { id: 18, name: "No ver móvil 1 hora antes de dormir", icon: "📵" },
    { id: 19, name: "Levantarse temprano", icon: "⏰" },
    { id: 20, name: "Correr", icon: "🏃" },
    { id: 21, name: "15 flexiones × 4", icon: "💪" }
];

const REASONS = [
    "Enferma / dolor",
    "Cansancio / poco sueño",
    "Falta de tiempo",
    "Estrés / ansiedad",
    "Viaje / fuera de rutina",
    "Olvido",
    "Evento social",
    "Trabajo / estudios",
    "Falta de motivación",
    "Lesión",
    "Otro"
];

const START_DATE_ISO = '2026-01-01';
const START_DATE_STR = START_DATE_ISO;
const DB_KEY = 'HabitTracker365_DB_v1';
const SOUND_KEY = 'HabitTracker365_soundEnabled';
const SHOP_KEY = 'HabitTracker365_Shop'; // fallback if needed, but we store inside DB
const PROFILE_PHOTO_KEY = 'HabitTracker365_ProfilePhoto';
const SHOP_ITEMS = [
    { id: 'cigarro', name: 'Cigarro', icon: '🚬', price: 5 },
    { id: 'cerveza', name: 'Cerveza', icon: '🍺', price: 3 },
    { id: 'energetica', name: 'Energética', icon: '⚡🥤', price: 4 },
    { id: 'chocolate', name: 'Chocolate', icon: '🍫', price: 2 },
    { id: 'pelicula', name: 'Película', icon: '🎬', price: 1 },
];

// State Management
let currentView = 'view-objectives';
let selectedHabitId = null;
let selectedReason = null;
let activeDateISO = null;
let lastStateChange = null;
let intervalUpdateTimer = null;
let intervalCheckDayChange = null;
let intervalPreStart = null;

function todayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
function compareISO(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
}
function isPreStart() {
    return compareISO(todayISO(), START_DATE_ISO) < 0;
}

function loadDB() {
    const raw = localStorage.getItem(DB_KEY);
    return raw ? JSON.parse(raw) : null;
}

function saveDB(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function ensureDB() {
    let db = loadDB();
    if (!db) {
        db = { habits: HABITS, logs: {} };
        const legacy = localStorage.getItem('habitTrackerData');
        if (legacy) {
            const legacyArr = JSON.parse(legacy);
            legacyArr.forEach(r => {
                if (!db.logs[r.date]) db.logs[r.date] = {};
                db.logs[r.date][r.objective_id] = {
                    status: r.state,
                    points: r.points || (r.state === 'Completed' ? 1 : 0),
                    reason: r.reason || ''
                };
            });
        }
        db.shop = { spentEuros: 0, history: [] };
        saveDB(db);
    } else {
        if (!db.shop) {
            db.shop = { spentEuros: 0, history: [] };
            saveDB(db);
        } else {
            if (typeof db.shop.spentEuros !== 'number') db.shop.spentEuros = 0;
            if (!Array.isArray(db.shop.history)) db.shop.history = [];
            saveDB(db);
        }
    }
}

function ensureDay(dateISO) {
    if (compareISO(dateISO, START_DATE_ISO) < 0) {
        return;
    }
    const db = loadDB();
    if (!db.logs[dateISO]) {
        db.logs[dateISO] = {};
        HABITS.forEach(h => {
            db.logs[dateISO][h.id] = { status: 'Pending', points: 0, reason: '' };
        });
        saveDB(db);
    }
}

// DOM Elements
const views = {
    prestart: document.getElementById('view-prestart'),
    objectives: document.getElementById('view-objectives'),
    action: document.getElementById('view-action'),
    reason: document.getElementById('view-reason'),
    progress: document.getElementById('view-progress'),
    shop: document.getElementById('view-shop')
};

const bottomNav = document.getElementById('bottom-nav');
const backBtn = document.getElementById('back-btn');
const headerTitle = document.getElementById('header-title');

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

function initApp() {
    ensureDB();
    activeDateISO = todayISO();
    if (compareISO(activeDateISO, START_DATE_ISO) < 0) {
        renderPreStart(activeDateISO);
        navigateTo('view-prestart');
        startPreStartTimer();
        return;
    }
    ensureDay(activeDateISO);
    if (!HABITS.every(h => h.icon)) {
        throw new Error('Icono faltante en algún hábito. Asigna icon en HABITS.');
    }
    renderHabitList();
    renderHUD();
    updateBalanceDisplays();
    renderReasonList();
    setupEventListeners();
    updateDateDisplays();
    startDayTimer();
    // ⚠️ Regla: nunca llamar setInterval sin guardar su ID
    intervalCheckDayChange = setInterval(checkDayChange, 30 * 1000);
    initSoundToggle();
    initProfilePhoto();
    initProfilePhotoUploader();
    ['btn-complete','btn-fail','sound-toggle','btn-export-csv'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('pressable');
    });
    attachPressableListeners(document);
    
    // Check local storage availability
    if (!storageAvailable('localStorage')) {
        alert("Tu navegador no soporta LocalStorage. Los datos no se guardarán.");
    }
    if ('serviceWorker' in navigator) {
        const segments = location.pathname.split('/').filter(Boolean);
        const basePath = segments.length ? `/${segments[0]}/` : '/';
        navigator.serviceWorker.register(basePath + 'sw.js', { scope: basePath })
            .then(() => console.log('SW registered'))
            .catch(err => console.error('SW failed', err));
    }
}

function startDayTimer() {
    // Update immediately
    updateTimer();
    
    // Update every second
    // ⚠️ Regla: nunca llamar setInterval sin guardar su ID
    intervalUpdateTimer = setInterval(updateTimer, 1000);
}

function updateTimer() {
    const now = new Date();
    // End of day is tomorrow at 00:00:00
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    
    let diff = end - now;
    
    // Robustness: if diff <= 0 (just passed midnight), reset logic
    if (diff <= 0) {
        // Force 00:00:00 for a moment
        diff = 0;
        
        // Trigger day change update if not already done for this specific midnight
        // Simple check: if app's currentDate is not same as real local date
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const localDateStr = `${year}-${month}-${day}`;

        if (activeDateISO !== localDateStr) {
            handleDayChange(localDateStr);
        }
    }
    
    // Convert to HH:MM:SS
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);
    
    const hStr = String(hours).padStart(2, '0');
    const mStr = String(minutes).padStart(2, '0');
    const sStr = String(seconds).padStart(2, '0');
    
    const timeStr = `${hStr}:${mStr}:${sStr}`;
    
    // Update DOM
    const homeTimer = document.getElementById('home-timer');
    
    if (homeTimer) homeTimer.textContent = timeStr;
}

function setupEventListeners() {
    // Navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const target = e.currentTarget.dataset.target;
            navigateTo(target);
            
            // Update active state
            document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
        });
    });

    // Back Button
    backBtn.addEventListener('click', () => {
        if (currentView === 'view-reason') {
            navigateTo('view-action', selectedHabitId); // Go back to action
        } else {
            navigateTo('view-objectives');
        }
    });

    // Action Buttons
    document.getElementById('btn-complete').addEventListener('click', () => {
        if (isPreStart()) {
            navigateTo('view-prestart');
            showNotification('Empieza el 01/01/2026');
            return;
        }
        const prev = getTodayStatus(selectedHabitId);
        const changingToCompleted = !(prev && prev.state === 'Completed');
        if (changingToCompleted) {
            playRewardSoundIfEnabled();
            launchMicroConfetti(400);
            lastStateChange = { habitId: selectedHabitId, from: prev ? prev.state : 'Pending', to: 'Completed' };
        }
        saveRecord(selectedHabitId, 'Completed');
    });

    document.getElementById('btn-fail').addEventListener('click', () => {
        if (isPreStart()) {
            navigateTo('view-prestart');
            showNotification('Empieza el 01/01/2026');
            return;
        }
        // Go to reason screen
        navigateTo('view-reason');
    });

    // Reason Submit
    document.getElementById('btn-submit-reason').addEventListener('click', () => {
        if (selectedReason) {
            if (isPreStart()) {
                navigateTo('view-prestart');
                showNotification('Empieza el 01/01/2026');
                return;
            }
            const prev = getTodayStatus(selectedHabitId);
            const changingToFailed = !(prev && prev.state === 'Failed');
            if (changingToFailed) {
                lastStateChange = { habitId: selectedHabitId, from: prev ? prev.state : 'Pending', to: 'Failed' };
            }
            saveRecord(selectedHabitId, 'Failed', selectedReason);
        }
    });

    const exportBtn = document.getElementById('btn-export-csv');
    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            exportCSV();
            showNotification('CSV exportado');
        });
    }
}

function checkDayChange() {
    const realToday = todayISO();
    if (realToday !== activeDateISO) {
        handleDayChange(realToday);
    }
}

function handleDayChange(newDateISO) {
    const db = loadDB();
    const prev = activeDateISO;
    if (prev) {
        const day = db.logs[prev] || {};
        const completedOnDate = Object.keys(day).filter(hid => day[hid]?.status === 'Completed').length;
        const wasPerfect = completedOnDate === 21;
        console.log(`Día ${prev} cerrado: ${wasPerfect ? 'perfecto' : 'no perfecto'}`);
    }
    activeDateISO = newDateISO;
    if (compareISO(activeDateISO, START_DATE_ISO) < 0) {
        updateDateDisplays();
        renderPreStart(activeDateISO);
        navigateTo('view-prestart');
        // ⚠️ Regla: nunca llamar initApp sin limpiar intervalos antes
        clearAllIntervals();
        startPreStartTimer();
        return;
    }
    ensureDay(activeDateISO);
    updateDateDisplays();
    renderHabitList();
    renderHUD();
    renderProgressList();
    if (currentView === 'view-action') {
        renderActionScreen();
    }
    showNotification('Nuevo día iniciado');
}

// Navigation Logic
function navigateTo(viewId, param = null) {
    if (isPreStart() && viewId !== 'view-prestart') {
        viewId = 'view-prestart';
    }
    // Hide all views
    Object.values(views).forEach(el => el.classList.remove('active', 'hidden'));
    Object.values(views).forEach(el => el.classList.add('hidden'));

    // Show target view
    const targetView = document.getElementById(viewId);
    targetView.classList.remove('hidden');
    targetView.classList.add('active');
    
    currentView = viewId;

    // Handle specific view logic
    if (viewId === 'view-prestart') {
        renderPreStart(activeDateISO);
        headerTitle.textContent = 'HabitTracker365';
        backBtn.classList.add('hidden');
        bottomNav.classList.add('hidden');
        disablePressableInteractions();
    } else if (viewId === 'view-objectives') {
        renderHabitList();
        renderHUD();
        applyPostStateChangeEffects();
        headerTitle.textContent = 'HabitTracker365';
        backBtn.classList.add('hidden');
        bottomNav.classList.remove('hidden');
        enablePressableInteractions();
    } else if (viewId === 'view-progress') {
        renderProgressList();
        headerTitle.textContent = 'Progreso';
        backBtn.classList.add('hidden');
        bottomNav.classList.remove('hidden');
        enablePressableInteractions();
    } else if (viewId === 'view-shop') {
        renderShop();
        headerTitle.textContent = 'Tienda';
        backBtn.classList.add('hidden');
        bottomNav.classList.remove('hidden');
        enablePressableInteractions();
    } else if (viewId === 'view-action') {
        selectedHabitId = param;
        renderActionScreen();
        headerTitle.textContent = 'Registrar';
        backBtn.classList.remove('hidden');
        bottomNav.classList.add('hidden');
        enablePressableInteractions();
    } else if (viewId === 'view-reason') {
        selectedReason = null; // Reset selection
        renderReasonList(); // Re-render to clear selection visuals
        document.getElementById('btn-submit-reason').classList.add('hidden');
        headerTitle.textContent = 'Motivo';
        backBtn.classList.remove('hidden');
        bottomNav.classList.add('hidden');
        enablePressableInteractions();
    }
}

// Rendering Functions
function renderHabitList() {
    const list = document.getElementById('habit-list');
    list.innerHTML = '';

    HABITS.forEach(habit => {
        const li = document.createElement('li');
        li.className = 'list-item pressable';
        li.setAttribute('data-habit-id', String(habit.id));
        
        const status = getTodayStatus(habit.id);
        let statusHtml = '';
        if (status) {
            if (status.state === 'Completed') {
                statusHtml = '<span class="habit-status status-done">✔ Completado</span>';
            } else if (status.state === 'Failed') {
                statusHtml = '<span class="habit-status status-failed">✘ Fallido</span>';
            } else {
                statusHtml = '<span class="habit-status">Pendiente</span>';
            }
        } else {
            statusHtml = '<span class="habit-status">Pendiente</span>';
        }

        li.innerHTML = `
            <div class="habit-meta"><span class="habit-icon">${habit.icon}</span><span class="habit-name">${habit.name}</span></div>
            ${statusHtml}
        `;

        li.addEventListener('click', () => {
            // Check if already completed today
            const currentStatus = getTodayStatus(habit.id);
            if (currentStatus && currentStatus.state === 'Completed') {
                showNotification("YA COMPLETADO HOY");
                return;
            }
            
            // Allow view/overwrite if not completed (e.g. pending or failed)
            navigateTo('view-action', habit.id);
        });

        list.appendChild(li);
    });
    attachPressableListeners(list);
}

function showNotification(message) {
    const toast = document.getElementById('notification-toast');
    if (!toast) return;
    
    toast.textContent = message;
    toast.classList.remove('hidden');
    // Force reflow
    void toast.offsetWidth;
    toast.classList.add('visible');
    
    // Hide after 3 seconds
    setTimeout(() => {
        toast.classList.remove('visible');
        setTimeout(() => {
            toast.classList.add('hidden');
        }, 300); // Wait for transition
    }, 2000);
}

function getSoundEnabled() {
    const v = localStorage.getItem(SOUND_KEY);
    if (v === null) return true;
    return v === 'true';
}
function setSoundEnabled(enabled) {
    localStorage.setItem(SOUND_KEY, enabled ? 'true' : 'false');
}
function initSoundToggle() {
    const btn = document.getElementById('sound-toggle');
    if (!btn) return;
    const enabled = getSoundEnabled();
    btn.classList.toggle('on', enabled);
    btn.textContent = enabled ? 'ON' : 'OFF';
    btn.addEventListener('click', () => {
        const now = !btn.classList.contains('on');
        btn.classList.toggle('on', now);
        btn.textContent = now ? 'ON' : 'OFF';
        setSoundEnabled(now);
    });
}
function playRewardSoundIfEnabled() {
    if (!getSoundEnabled()) return;
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.28);
        setTimeout(() => ctx.close(), 400);
    } catch (e) {}
}
function launchMicroConfetti(durationMs = 400) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const overlay = document.getElementById('confetti');
    if (!overlay) return;
    const originEl = document.getElementById('btn-complete');
    const rect = originEl ? originEl.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;
    const count = Math.floor(20 + Math.random() * 20);
    const colors = ['#30d158', '#ffd60a', '#0a84ff', '#ff453a', '#ffffff'];
    const pieces = [];
    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        const size = 4 + Math.random() * 6;
        const angle = Math.random() * 2 * Math.PI;
        const distance = 40 + Math.random() * 60;
        const dx = Math.cos(angle) * distance;
        const dy = Math.sin(angle) * distance + 60;
        const startX = originX + (Math.random() - 0.5) * 20;
        const startY = originY + (Math.random() - 0.5) * 10;
        p.className = 'confetti-piece';
        p.style.width = `${size}px`;
        p.style.height = `${size}px`;
        p.style.background = colors[i % colors.length];
        p.style.left = `${startX}px`;
        p.style.top = `${startY}px`;
        p.style.transform = `translate(0px, 0px) rotate(0deg)`;
        p.style.opacity = '1';
        overlay.appendChild(p);
        pieces.push({ el: p, dx, dy });
    }
    requestAnimationFrame(() => {
        pieces.forEach(({ el, dx, dy }) => {
            const rot = (Math.random() * 120 - 60);
            el.style.transform = `translate(${dx}px, ${dy}px) rotate(${rot}deg)`;
            el.style.opacity = '0';
        });
    });
    setTimeout(() => {
        pieces.forEach(({ el }) => {
            if (el.parentNode) el.parentNode.removeChild(el);
        });
    }, durationMs);
}

function initProfilePhoto() {
    const img = document.getElementById('profile-img');
    const initial = document.getElementById('profile-initial');
    if (!img) return;
    const b64 = localStorage.getItem(PROFILE_PHOTO_KEY);
    if (b64) {
        img.src = `data:image/jpeg;base64,${b64}`;
    }
    img.addEventListener('load', () => {
        if (initial) initial.classList.add('hidden');
        img.classList.remove('hidden');
    });
    img.addEventListener('error', () => {
        if (initial) initial.classList.remove('hidden');
        img.classList.add('hidden');
    });
}

function initProfilePhotoUploader() {
    const btn = document.getElementById('btn-change-photo');
    const input = document.getElementById('input-photo');
    const img = document.getElementById('profile-img');
    if (!btn || !input || !img) return;
    btn.addEventListener('click', () => {
        input.click();
    });
    input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result;
            const parts = String(result).split(',');
            const base64 = parts.length > 1 ? parts[1] : parts[0];
            localStorage.setItem(PROFILE_PHOTO_KEY, base64);
            img.src = `data:${file.type};base64,${base64}`;
        };
        reader.readAsDataURL(file);
        input.value = '';
    });
}
function renderHUD() {
    const records = getAllRecords();
    
    // Parse Dates strictly from YYYY-MM-DD to avoid TZ issues
    const [cy, cm, cd] = activeDateISO.split('-').map(Number);
    const now = new Date(cy, cm - 1, cd);
    
    const [sy, sm, sd] = START_DATE_STR.split('-').map(Number);
    const startDate = new Date(sy, sm - 1, sd);

    // 1. Time Logic
    const diffTime = now - startDate;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)); 
    const timeVal = Math.max(0, diffDays); 
    
    const timePercent = Math.min(100, (timeVal / 365) * 100);
    document.getElementById('hud-time-val').textContent = `${timeVal}/365`;
    document.getElementById('hud-time-bar').style.width = `${timePercent}%`;

    // 2. Experience Logic
    const completedCount = records.filter(r => r.state === 'Completed').length;
    const maxExp = 7665;
    const expPercent = Math.round((completedCount / maxExp) * 100);
    
    document.getElementById('hud-exp-val').textContent = `${completedCount}/${maxExp} (${expPercent}%)`;
    document.getElementById('hud-exp-bar').style.width = `${Math.min(100, (completedCount / maxExp) * 100)}%`;
    updateBalanceDisplays();

    // 3. Health Logic
    // Count non-perfect days from START_DATE to yesterday (i.e., 0 to timeVal - 1)
    let nonPerfectDays = 0;
    
    for (let i = 0; i < timeVal; i++) {
        const d = new Date(startDate);
        d.setDate(d.getDate() + i);
        
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const dStr = `${y}-${m}-${day}`;
        
        const completedOnDate = records.filter(r => r.date === dStr && r.state === 'Completed').length;
        
        // If not all 21 habits completed, it's a failed day
        if (completedOnDate < 21) {
            nonPerfectDays++;
        }
    }
    
    const currentHealth = 365 - nonPerfectDays;
    const healthPercent = Math.max(0, (currentHealth / 365) * 100);

    document.getElementById('hud-health-val').textContent = `${currentHealth}/365`;
    document.getElementById('hud-health-bar').style.width = `${healthPercent}%`;
}

function renderActionScreen() {
    const habit = HABITS.find(h => h.id === selectedHabitId);
    if (!habit) return;

    document.getElementById('action-habit-name').innerHTML = `<span class="habit-icon">${habit.icon}</span><span class="habit-name">${habit.name}</span>`;
    document.getElementById('action-date').textContent = formatDate(activeDateISO);

    // Check existing status
    const record = getTodayStatus(selectedHabitId);
    const statusMsg = document.getElementById('action-status-msg');
    
    if (record) {
        if (record.state === 'Completed') {
            statusMsg.innerHTML = `<span style="color:var(--success-color)">Ya completado hoy.</span>`;
        } else if (record.state === 'Failed') {
            statusMsg.innerHTML = `<span style="color:var(--danger-color)">Marcado como fallido: ${record.reason || ''}</span>`;
        } else {
            statusMsg.innerHTML = '';
        }
    } else {
        statusMsg.innerHTML = '';
    }
}

function renderReasonList() {
    const list = document.getElementById('reason-list');
    list.innerHTML = '';

    REASONS.forEach(reason => {
        const li = document.createElement('li');
        li.className = 'list-item';
        li.textContent = reason;
        
        li.addEventListener('click', () => {
            // Select logic
            document.querySelectorAll('#reason-list .list-item').forEach(item => item.classList.remove('selected'));
            li.classList.add('selected');
            selectedReason = reason;
            document.getElementById('btn-submit-reason').classList.remove('hidden');
        });

        list.appendChild(li);
    });
}

function renderProgressList() {
    const list = document.getElementById('progress-list');
    list.innerHTML = '';

    const records = getAllRecords();

    HABITS.forEach(habit => {
        // Calculate stats
        const habitRecords = records.filter(r => r.objective_id === habit.id && r.state === 'Completed');
        const daysCompleted = habitRecords.length;
        
        // Calculate percentage: (daysCompleted / 365) * 100
        const rawPercent = (daysCompleted / 365) * 100;
        
        // Format: 2 decimals, use comma for decimal separator (Spanish convention)
        // Example: 0.2739... -> "0.27" -> "0,27"
        const displayPercentStr = rawPercent.toFixed(2).replace('.', ',');
        
        // Bar width capped at 100%
        const barWidth = Math.min(100, rawPercent);

        const li = document.createElement('li');
        li.className = 'progress-card';
        li.innerHTML = `
            <div class="progress-header">
                <div class="habit-meta"><span class="habit-icon">${habit.icon}</span><span class="habit-name">${habit.name}</span></div>
                <span class="habit-status">${daysCompleted}/365 días (${displayPercentStr} %)</span>
            </div>
            <div class="progress-bar-bg">
                <div class="progress-bar-fill" style="width: ${barWidth}%"></div>
            </div>
        `;
        list.appendChild(li);
    });
}

// Data Logic
function saveRecord(habitId, state, reason = null) {
    if (isPreStart()) {
        navigateTo('view-prestart');
        showNotification('Empieza el 01/01/2026');
        return;
    }
    ensureDay(activeDateISO);
    const db = loadDB();
    db.logs[activeDateISO][habitId] = {
        status: state,
        points: state === 'Completed' ? 1 : 0,
        reason: state === 'Failed' ? (reason || '') : ''
    };
    saveDB(db);
    updateBalanceDisplays();

    // Return to main
    navigateTo('view-objectives');
}

function getAllRecords() {
    const db = loadDB();
    const out = [];
    Object.keys(db.logs).forEach(date => {
        const day = db.logs[date];
        Object.keys(day).forEach(k => {
            const hid = Number(k);
            const entry = day[k];
            out.push({
                date,
                objective_id: hid,
                state: entry.status,
                points: entry.points,
                reason: entry.reason
            });
        });
    });
    return out;
}

function getTodayStatus(habitId) {
    const db = loadDB();
    const day = db.logs[activeDateISO];
    if (!day) return null;
    const entry = day[habitId];
    if (!entry) return null;
    return { state: entry.status, reason: entry.reason };
}

// Helpers
function updateDateDisplays() {
    const dateStr = formatDateShort(activeDateISO);
    document.getElementById('home-date').textContent = dateStr;
}

function formatDateShort(dateISO) {
    const [y, m, d] = dateISO.split('-').map(Number);
    const dd = String(d).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    return `${dd}/${mm}/${y}`;
}
function getExpTotal() {
    const records = getAllRecords();
    return records.filter(r => r.state === 'Completed').length;
}
function getShopData() {
    const db = loadDB();
    if (!db.shop) {
        db.shop = { spentEuros: 0, history: [] };
        saveDB(db);
    }
    return db.shop;
}
function setShopData(shop) {
    const db = loadDB();
    db.shop = shop;
    saveDB(db);
}
function computeBalance() {
    const expTotal = getExpTotal();
    const earnedEuros = Math.floor(expTotal / 100);
    const shop = getShopData();
    let spentEuros = shop.spentEuros || 0;
    if (spentEuros > earnedEuros) {
        spentEuros = earnedEuros;
        shop.spentEuros = spentEuros;
        setShopData(shop);
    }
    const balanceEuros = Math.max(0, earnedEuros - spentEuros);
    return { earnedEuros, spentEuros, balanceEuros };
}
function updateBalanceDisplays() {
    const { balanceEuros } = computeBalance();
    const hudPill = document.getElementById('hud-balance-pill');
    if (hudPill) hudPill.textContent = `${balanceEuros} €`;
    const shopPill = document.getElementById('shop-balance-pill');
    if (shopPill) shopPill.textContent = `${balanceEuros} €`;
}
function renderShop() {
    updateBalanceDisplays();
    const { balanceEuros } = computeBalance();
    const list = document.getElementById('shop-list');
    list.innerHTML = '';
    SHOP_ITEMS.forEach(item => {
        const li = document.createElement('li');
        li.className = 'shop-card';
        const disabled = balanceEuros < item.price;
        li.innerHTML = `
            <div class="shop-item-meta">
                <span class="shop-item-icon">${item.icon}</span>
                <span class="shop-item-name">${item.name}</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
                <span class="shop-item-price">${item.price} €</span>
                <button class="btn btn-primary pressable" ${disabled ? 'disabled' : ''} data-id="${item.id}">Comprar</button>
            </div>
        `;
        list.appendChild(li);
    });
    list.querySelectorAll('button[data-id]').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            const item = SHOP_ITEMS.find(i => i.id === id);
            attemptPurchase(item);
        });
    });
    renderShopHistory();
    attachPressableListeners(list);
}
function attemptPurchase(item) {
    const { earnedEuros, balanceEuros } = computeBalance();
    if (balanceEuros < item.price) {
        showNotification('Saldo insuficiente');
        return;
    }
    const shop = getShopData();
    shop.spentEuros = (shop.spentEuros || 0) + item.price;
    // clamp in case earned dropped (unlikely), handled by computeBalance but keep consistent
    if (shop.spentEuros > Math.floor(getExpTotal() / 100)) {
        shop.spentEuros = Math.floor(getExpTotal() / 100);
    }
    shop.history = shop.history || [];
    shop.history.unshift({
        ts: Date.now(),
        itemId: item.id,
        itemName: item.name,
        price: item.price
    });
    shop.history = shop.history.slice(0, 10);
    setShopData(shop);
    showNotification(`Comprado: ${item.name} (-${item.price}€)`);
    updateBalanceDisplays();
    renderShop();
}
function renderShopHistory() {
    const wrap = document.getElementById('shop-history-list');
    if (!wrap) return;
    wrap.innerHTML = '';
    const shop = getShopData();
    const list = shop.history || [];
    if (list.length === 0) {
        const li = document.createElement('li');
        li.className = 'list-item';
        li.textContent = 'Sin compras aún';
        wrap.appendChild(li);
        return;
    }
    list.forEach(entry => {
        const date = new Date(entry.ts);
        const dateStr = date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
        const li = document.createElement('li');
        li.className = 'list-item';
        li.innerHTML = `
            <span>${dateStr} — ${entry.itemName}</span>
            <span class="shop-item-price">${entry.price} €</span>
        `;
        wrap.appendChild(li);
    });
}

function formatDate(dateString) {
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const date = new Date(dateString);
    // Fix timezone offset issue manually or just use string manipulation since input is YYYY-MM-DD
    // Actually, new Date('YYYY-MM-DD') parses as UTC.
    // Let's create date object treating the string as local.
    const [y, m, d] = dateString.split('-').map(Number);
    const localDate = new Date(y, m - 1, d);
    
    return localDate.toLocaleDateString('es-ES', options);
}

function renderPreStart(todayIso) {
    const title = document.getElementById('prestart-title');
    const msg = document.getElementById('prestart-message');
    const sub = document.getElementById('prestart-subline');
    const cd = document.getElementById('prestart-countdown');
    if (title) title.textContent = 'HabitTracker365';
    if (msg) msg.textContent = 'Empieza el 01/01/2026';
    if (sub) sub.textContent = `Hoy es ${formatDateShort(todayIso)}`;
    if (cd) {
        cd.textContent = computePreStartCountdown();
    }
}

function computePreStartCountdown() {
    const now = new Date();
    const [y, m, d] = START_DATE_ISO.split('-').map(Number);
    const start = new Date(y, m - 1, d, 0, 0, 0);
    let diff = start - now;
    if (diff < 0) diff = 0;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);
    const hh = String(hours).padStart(2, '0');
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');
    return `Faltan ${days} días / ${hh}:${mm}:${ss}`;
}

function startPreStartTimer() {
    const tick = () => {
        const cd = document.getElementById('prestart-countdown');
        if (cd) cd.textContent = computePreStartCountdown();
        if (!isPreStart()) {
            // ⚠️ Regla: nunca llamar initApp sin limpiar intervalos antes
            clearAllIntervals();
            initApp();
        }
    };
    tick();
    // ⚠️ Regla: nunca llamar setInterval sin guardar su ID
    intervalPreStart = setInterval(tick, 1000);
}

function clearAllIntervals() {
    if (intervalUpdateTimer) {
        clearInterval(intervalUpdateTimer);
        intervalUpdateTimer = null;
    }
    if (intervalCheckDayChange) {
        clearInterval(intervalCheckDayChange);
        intervalCheckDayChange = null;
    }
    if (intervalPreStart) {
        clearInterval(intervalPreStart);
        intervalPreStart = null;
    }
}
function storageAvailable(type) {
    try {
        var storage = window[type],
            x = '__storage_test__';
        storage.setItem(x, x);
        storage.removeItem(x);
        return true;
    }
    catch(e) {
        return false;
    }
}

function exportCSV() {
    const db = loadDB();
    const dates = Object.keys(db.logs).sort();
    const habitsSorted = [...HABITS].sort((a, b) => a.id - b.id);
    const header = ['date','habitId','habitName','status','points','reason'];
    const rows = [header.join(',')];
    function q(v) {
        const s = String(v ?? '');
        if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
        return s;
    }
    dates.forEach(date => {
        habitsSorted.forEach(h => {
            const entry = db.logs[date][h.id] || { status: 'Pending', points: 0, reason: '' };
            const line = [
                q(date),
                q(h.id),
                q(h.name),
                q(entry.status),
                q(entry.points),
                q(entry.reason)
            ].join(',');
            rows.push(line);
        });
    });
    const csv = rows.join('\r\n') + '\r\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HabitTracker365_Logs_${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function attachPressableListeners(root) {
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nodes = root.querySelectorAll('.pressable');
    nodes.forEach(el => {
        if (el.dataset.pressableBound === '1') return;
        el.dataset.pressableBound = '1';
        el.addEventListener('pointerdown', () => {
            if (reduced) return;
            el.classList.add('is-pressing');
        });
        const end = () => {
            el.classList.remove('is-pressing');
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointerleave', end);
        el.addEventListener('pointercancel', end);
    });
}

function disablePressableInteractions() {
    document.querySelectorAll('.pressable').forEach(el => {
        el.classList.remove('pressable');
        el.dataset.prestartDisabled = '1';
    });
}
function enablePressableInteractions() {
    document.querySelectorAll('[data-prestart-disabled="1"]').forEach(el => {
        el.classList.add('pressable');
        delete el.dataset.prestartDisabled;
    });
    attachPressableListeners(document);
}
function applyPostStateChangeEffects() {
    if (!lastStateChange) return;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { habitId, from, to } = lastStateChange;
    const li = document.querySelector(`li.list-item[data-habit-id="${habitId}"]`);
    if (li && !reduced) {
        const cls = to === 'Completed' ? 'flash-success' : 'flash-fail';
        li.classList.add(cls);
        setTimeout(() => {
            li.classList.remove(cls);
        }, 150);
        const badge = li.querySelector('.habit-status');
        if (badge) {
            const toCls = to === 'Completed' ? 'status-done' : (to === 'Failed' ? 'status-failed' : '');
            const fromCls = from === 'Completed' ? 'status-done' : (from === 'Failed' ? 'status-failed' : '');
            badge.className = `habit-status ${fromCls}`.trim();
            void badge.offsetWidth;
            requestAnimationFrame(() => {
                badge.className = `habit-status ${toCls}`.trim();
            });
        }
    }
    lastStateChange = null;
}
