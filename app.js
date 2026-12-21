// ==========================================
// 1. IndexedDB Persistence Layer
// ==========================================
const DB_NAME = 'KidsRoutineDB';
const DB_VERSION = 1;
const PRELOADED_IMAGES = [
  './assets/images/task1.png',
  './assets/images/task2.png',
  './assets/images/task3.png',
  './assets/images/task4.png',
  './assets/images/task5.png',
  './assets/images/task6.png',
  './assets/images/task7.png',
  './assets/images/task8.png',
  './assets/images/task9.png',
  './assets/images/task10.png',
  './assets/images/task11.png',
  './assets/images/task12.png',
  './assets/images/task13.png',
  './assets/images/task14.png',
  './assets/images/task15.png',
  './assets/images/task16.png',
  './assets/images/task17.png',
  './assets/images/task18.png',
  './assets/images/task19.png',
  './assets/images/task20.png',
  './assets/images/task21.png',
  './assets/images/task22.png',
  './assets/images/task23.png',
  './assets/images/task24.png',
];
let currentTaskImageIndex = null;
let db;

function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e) => {
      db = e.target.result;
      if (!db.objectStoreNames.contains('profiles')) db.createObjectStore('profiles', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('routines')) db.createObjectStore('routines', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('state')) db.createObjectStore('state', { keyPath: 'id' });
    };
    request.onsuccess = (e) => { db = e.target.result; resolve(); };
    request.onerror = (e) => reject(e);
  });
}

function dbPut(storeName, data) {
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(data);
    tx.oncomplete = () => resolve();
  });
}

function dbGetAll(storeName) {
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result);
  });
}

function dbDelete(storeName, id) {
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
  });
}

// ==========================================
// 2. Audio Engine (Spatial Panning & State)
// ==========================================
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let globalBGM = null;
let playingBgmKey = null;
let previewSource = null;

// Background music choices. Each has a normal track and its own urgent (overtime) track.
// The keys must match entries in AUDIO_PATHS. To add another song, add it in both places.
const MUSIC_THEMES = [
  { id: 'classic', name: 'Classic', standard: 'standard', urgent: 'urgent' },
  { id: 'adventure', name: 'Adventure', standard: 'adventureStandard', urgent: 'adventureUrgent' }
];
let currentMusic = 'classic';
let activeSfxCount = 0;

const bgmGainNode = audioCtx.createGain();
const musicMuteGain = audioCtx.createGain();
const sfxMuteGain = audioCtx.createGain();

bgmGainNode.connect(musicMuteGain);
musicMuteGain.connect(audioCtx.destination);
sfxMuteGain.connect(audioCtx.destination);

let isMusicMuted = false;
let isSoundMuted = false;

function toggleMusicMute() {
  isMusicMuted = !isMusicMuted;
  musicMuteGain.gain.setValueAtTime(isMusicMuted ? 0 : 1, audioCtx.currentTime);
  updateAllMuteButtons();
}

function toggleSoundMute() {
  isSoundMuted = !isSoundMuted;
  sfxMuteGain.gain.setValueAtTime(isSoundMuted ? 0 : 1, audioCtx.currentTime);
  updateAllMuteButtons();
}

function updateAllMuteButtons() {
  activeInstances.forEach(instance => {
    instance.updateMuteButtonsText();
  });
}

const AUDIO_PATHS = {
  standard: 'assets/audio/bgm-standard.mp3',
  urgent: 'assets/audio/bgm-urgent.mp3',
  adventureStandard: 'assets/audio/bgm-adventure.mp3',
  adventureUrgent: 'assets/audio/bgm-adventure-urgent.mp3',
  complete: 'assets/audio/sfx-complete.mp3',
  warning: 'assets/audio/sfx-warning.mp3',
  victory: 'assets/audio/sfx-victory.mp3'
};
const audioBuffers = {};

async function loadAudio() {
  for (const [key, path] of Object.entries(AUDIO_PATHS)) {
    try {
      const res = await fetch(path);
      const arrayBuffer = await res.arrayBuffer();
      audioBuffers[key] = await audioCtx.decodeAudioData(arrayBuffer);
    } catch (e) {
      console.warn(`Audio file missing, proceeding without: ${path}`);
    }
  }
}

// Buffer key for the chosen music; falls back to Classic if that file didn't load.
function bgmKeyFor(themeId, type) {
  const theme = MUSIC_THEMES.find(t => t.id === themeId) || MUSIC_THEMES[0];
  return audioBuffers[theme[type]] ? theme[type] : MUSIC_THEMES[0][type];
}

// type is 'standard' or 'urgent'
function playBGM(type) {
  const key = bgmKeyFor(currentMusic, type);
  if (playingBgmKey === key && globalBGM) return;
  stopBGM();
  if (!audioBuffers[key]) return;
  const source = audioCtx.createBufferSource();
  source.buffer = audioBuffers[key];
  source.loop = true;
  source.connect(bgmGainNode);
  source.start(0);
  globalBGM = source;
  playingBgmKey = key;
  
  bgmGainNode.gain.cancelScheduledValues(audioCtx.currentTime);
  bgmGainNode.gain.setValueAtTime(1.0, audioCtx.currentTime);
}

function stopBGM() {
  if (globalBGM) { globalBGM.stop(); globalBGM = null; }
}

// Lets the kids hear a song while choosing it
function previewMusic(themeId) {
  stopPreview();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const buffer = audioBuffers[bgmKeyFor(themeId, 'standard')];
  if (!buffer) return;
  previewSource = audioCtx.createBufferSource();
  previewSource.buffer = buffer;
  previewSource.loop = true;
  previewSource.connect(musicMuteGain);
  previewSource.start(0);
}

function stopPreview() {
  if (previewSource) { previewSource.stop(); previewSource = null; }
}

function playSFX(type, panValue = 0) {
  if (!audioBuffers[type]) return;
  const source = audioCtx.createBufferSource();
  source.buffer = audioBuffers[type];
  if (audioCtx.createStereoPanner) {
    const panner = audioCtx.createStereoPanner();
    panner.pan.value = panValue;
    source.connect(panner);
    panner.connect(sfxMuteGain);
  } else {
    source.connect(sfxMuteGain);
  }

  if (globalBGM) {
    activeSfxCount++;
    const t = audioCtx.currentTime;
    bgmGainNode.gain.cancelScheduledValues(t);
    bgmGainNode.gain.linearRampToValueAtTime(0.2, t + 0.1); 

    source.onended = () => {
      activeSfxCount--;
      if (activeSfxCount <= 0) {
        activeSfxCount = 0; 
        const endTime = audioCtx.currentTime;
        bgmGainNode.gain.cancelScheduledValues(endTime);
        const holdDuration = 1.0; 
        const fadeDuration = 0.5; 

        bgmGainNode.gain.setValueAtTime(0.2, endTime + holdDuration); 
        bgmGainNode.gain.linearRampToValueAtTime(1.0, endTime + holdDuration + fadeDuration);
      }
    };
  }

  source.start(0);
}

// ==========================================
// 3. Application State & Navigation
// ==========================================
let currentMode = 'kids';
let activeInstances = [];
let currentDayTypeFilter = 'school';
let profiles = [];
let routines = [];
let selectedKidsForRoutine = [];
let pendingRoutineId = null;
const UI = {
  kidsHub: document.getElementById('view-kids-hub'),
  activeRoutine: document.getElementById('view-active-routine'),
  parentDash: document.getElementById('view-parent-dash'),
  routineBuilder: document.getElementById('view-routine-builder'),
  navToggle: document.getElementById('global-nav-toggle')
};
async function initApp() {
  await initDB();
  await loadAudio();
  profiles = await dbGetAll('profiles');
  routines = await dbGetAll('routines');
  routines.sort((a, b) => {
    if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
    return a.id.localeCompare(b.id);
  });
  const session = await dbGetAll('state');
  if (session.length > 0 && session[0].instances.length > 0) {
    document.getElementById('modal-recovery').classList.remove('hidden');
    window.recoveredState = session[0].instances;
  } else {
    if (profiles.length === 0) switchView('parentDash');
    else renderKidsHub();
  }
  
  setupEventListeners();
}

function updatePWAThemeColor() {
  const metaTag = document.getElementById('pwa-theme-color');
  if (metaTag) {
    const activeEl = Object.values(UI).find(el => el && !el.classList.contains('hidden'));
    if (activeEl) {
      const partition = activeEl.querySelector('.partition');
      const elementToMeasure = partition || activeEl;
      const computedBg = window.getComputedStyle(elementToMeasure).backgroundColor;
      metaTag.setAttribute('content', computedBg);
    }
  }
}

function switchView(viewName) {
  Object.values(UI).forEach(el => { if (el) el.classList.add('hidden'); });
  let activeEl = null;
  if (viewName === 'kidsHub') { 
    UI.kidsHub.classList.remove('hidden'); 
    currentMode = 'kids'; 
    UI.navToggle.style.display = 'block'; 
    UI.navToggle.className = 'nav-toggle kids-mode';
    activeEl = UI.kidsHub;
  }
  if (viewName === 'parentDash') { 
    UI.parentDash.classList.remove('hidden'); 
    currentMode = 'parent'; 
    renderParentDash();
    UI.navToggle.style.display = 'block';
    UI.navToggle.className = 'nav-toggle parent-mode';
    activeEl = UI.parentDash;
  }
  if (viewName === 'activeRoutine') { 
    UI.activeRoutine.classList.remove('hidden'); 
    UI.navToggle.style.display = 'none';
    activeEl = UI.activeRoutine;
  }
  if (viewName === 'routineBuilder') { 
    UI.routineBuilder.classList.remove('hidden'); 
    UI.navToggle.style.display = 'none';
    activeEl = UI.routineBuilder;
  }
  
  requestAnimationFrame(updatePWAThemeColor);
}

UI.navToggle.addEventListener('click', () => {
  if (currentMode === 'kids') {
    gateOnPass = null;
    generateGate();
    document.getElementById('modal-gate').classList.remove('hidden');
  } else {
    switchView('kidsHub');
  }
});
// ==========================================
// 4. Parent Gate (Prime Number Logic)
// ==========================================
function isPrime(num) {
  for(let i = 2, s = Math.sqrt(num); i <= s; i++) if(num % i === 0) return false;
  return num > 1;
}

let gateOnPass = null; // optional callback run after the parent gate is passed

function generateGate() {
  const grid = document.getElementById('gate-grid');
  grid.innerHTML = '';
  const primes = [11, 13, 17, 19, 23, 29, 31, 37, 41, 43];
  const nonPrimes = [9, 12, 14, 15, 16, 18, 20, 21, 22, 24, 25, 26, 27, 28];
  const targetPrime = primes[Math.floor(Math.random() * primes.length)];
  let options = [targetPrime];
  while(options.length < 9) {
    const np = nonPrimes[Math.floor(Math.random() * nonPrimes.length)];
    if (!options.includes(np)) options.push(np);
  }
  options.sort(() => Math.random() - 0.5);
  
  options.forEach(num => {
    const btn = document.createElement('button');
    btn.textContent = num;
    btn.onclick = () => {
      if (num === targetPrime) {
        document.getElementById('modal-gate').classList.add('hidden');
        if (gateOnPass) { const cb = gateOnPass; gateOnPass = null; cb(); }
        else switchView('parentDash');
      } else {
        generateGate(); 
      }
    };
    grid.appendChild(btn);
  });
}

window.openParentGate = (onPass) => {
  gateOnPass = onPass;
  generateGate();
  document.getElementById('modal-gate').classList.remove('hidden');
};

// ==========================================
// 5. Parent Dashboard & Builder
// ==========================================
async function renderParentDash() {
  const pList = document.getElementById('profile-list');
  pList.innerHTML = '';
  profiles.forEach(p => {
    const div = document.createElement('div');
    div.innerHTML = `${p.name} <button onclick="deleteProfile('${p.id}')">Del</button>`;
    pList.appendChild(div);
  });
      const rList = document.getElementById('parent-routine-list');
    rList.innerHTML = '';
  routines.forEach((r, i) => {
    const div = document.createElement('div');
    div.className = 'task-panel'; 
    div.dataset.index = i;
    
    div.innerHTML = `
      <div style="display: flex; align-items: center; gap: 12px; width: 100%;">
        <span style="flex: 1; font-weight: bold;">${r.name}</span>
        <button onclick="editRoutine('${r.id}')">Edit</button> 
        <button onclick="duplicateRoutine('${r.id}')">Copy</button> 
        <button onclick="deleteRoutine('${r.id}')" style="background: #dd3938; color: white;">Del</button>
        <span class="drag-handle" title="Drag to reorder">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <circle cx="8" cy="6" r="2"></circle><circle cx="16" cy="6" r="2"></circle>
            <circle cx="8" cy="12" r="2"></circle><circle cx="16" cy="12" r="2"></circle>
            <circle cx="8" cy="18" r="2"></circle><circle cx="16" cy="18" r="2"></circle>
          </svg>
        </span>
      </div>`;
    rList.appendChild(div);
  });
}

document.getElementById('btn-add-profile').onclick = async () => {
  const name = document.getElementById('new-profile-name').value;
  if (!name) return;
  const newProfile = { id: Date.now().toString(), name };
  await dbPut('profiles', newProfile);
  profiles.push(newProfile);
  document.getElementById('new-profile-name').value = '';
  renderParentDash();
};
window.deleteProfile = async (id) => { await dbDelete('profiles', id); profiles = profiles.filter(p => p.id !== id); renderParentDash(); };
window.deleteRoutine = async (id) => { 
  window.customConfirm("Delete Routine?", async () => {
    await dbDelete('routines', id); routines = routines.filter(r => r.id !== id); renderParentDash(); 
  });
};
window.duplicateRoutine = async (id) => {
  const original = routines.find(r => r.id === id);
  if (!original) return;
  const clone = JSON.parse(JSON.stringify(original));
  clone.id = Date.now().toString();
  clone.name = `${original.name} (Copy)`;
  clone.order = routines.length;
  await dbPut('routines', clone);
  routines.push(clone);
  renderParentDash();
};

let currentEditingRoutine = null;
document.getElementById('btn-new-routine').onclick = () => {
  currentEditingRoutine = { id: Date.now().toString(), name: '', dayType: 'school', stagesEnabled: false, stageCount: 2, tasks: [] };
  renderBuilder();
  switchView('routineBuilder');
};

window.editRoutine = (id) => {
  currentEditingRoutine = JSON.parse(JSON.stringify(routines.find(r => r.id === id)));
  if (!currentEditingRoutine.dayType) currentEditingRoutine.dayType = 'school';
  if (currentEditingRoutine.stagesEnabled === undefined) currentEditingRoutine.stagesEnabled = false;
  if (!currentEditingRoutine.stageCount) currentEditingRoutine.stageCount = 2;
  renderBuilder();
  switchView('routineBuilder');
};

function renderBuilder() {
  document.getElementById('builder-routine-name').value = currentEditingRoutine.name;
  
  let dayTypeSelect = document.getElementById('builder-routine-daytype');
  if (!dayTypeSelect) {
    dayTypeSelect = document.createElement('select');
    dayTypeSelect.id = 'builder-routine-daytype';
    dayTypeSelect.style.margin = '10px 0';
    dayTypeSelect.style.display = 'block';
    dayTypeSelect.onchange = (e) => { currentEditingRoutine.dayType = e.target.value; };
    const nameInput = document.getElementById('builder-routine-name');
    nameInput.parentNode.insertBefore(dayTypeSelect, nameInput.nextSibling);
  }
  dayTypeSelect.innerHTML = `
    <option value="school" ${currentEditingRoutine.dayType === 'school' ? 'selected' : ''}>School Day</option>
    <option value="free" ${currentEditingRoutine.dayType === 'free' ? 'selected' : ''}>Weekend / Holiday</option>
  `;

  const tList = document.getElementById('builder-task-list');
  let stageBox = document.getElementById('builder-stage-settings');
  if (!stageBox) {
    stageBox = document.createElement('div');
    stageBox.id = 'builder-stage-settings';
    tList.parentNode.insertBefore(stageBox, tList);
  }
  const rs = currentEditingRoutine;
  stageBox.innerHTML = `
    <div class="stage-settings">
      <button class="btn-stage-toggle ${rs.stagesEnabled ? 'on' : ''}" onclick="toggleStages()">${rs.stagesEnabled ? 'Stages: On' : 'Stages: Off'}</button>
      ${rs.stagesEnabled ? `<select onchange="setStageCount(parseInt(this.value))">
        ${Array.from({ length: MAX_STAGES - 1 }, (_, k) => `<option value="${k + 2}" ${rs.stageCount === k + 2 ? 'selected' : ''}>${k + 2} stages</option>`).join('')}
      </select>` : ''}
    </div>`;
  tList.innerHTML = '';
  currentEditingRoutine.tasks.forEach((t, i) => {
    const div = document.createElement('div');
    const isChained = i > 0 && !!t.chained;
    const hasNext = !!currentEditingRoutine.tasks[i + 1]?.chained;
    const r = currentEditingRoutine;
    const skipMode = getSkipMode(t);
    div.className = 'panel task-panel' + (isChained ? ' chained' : '') + (hasNext ? ' chain-next' : ''); 
    div.dataset.index = i;
    const imgName = t.img ? t.img.split('/').pop() : 'No image';
    
    div.innerHTML = `
      <div class="task-header">
        <input type="text" value="${t.name}" onchange="currentEditingRoutine.tasks[${i}].name = this.value" placeholder="Task Name" class="task-name-input">
        
        <div class="task-actions">
          ${r.stagesEnabled ? `<span class="stage-badge ${t.stage ? '' : 'floating'}">${t.stage ? 'Stage ' + t.stage : 'Floating'}</span>` : ''}
          <span class="toggle-icon">
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </span>
          ${isChained ? `<span class="chain-icon" title="Chained to the previous task"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"></path><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"></path></svg></span>` : `<span class="drag-handle" title="Drag to reorder">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <circle cx="8" cy="6" r="2"></circle><circle cx="16" cy="6" r="2"></circle>
              <circle cx="8" cy="12" r="2"></circle><circle cx="16" cy="12" r="2"></circle>
              <circle cx="8" cy="18" r="2"></circle><circle cx="16" cy="18" r="2"></circle>
            </svg>
          </span>`}
        </div>
      </div>
      
      <div class="task-details-wrapper">
        <div class="task-details">
          <div class="input-group">
            <label>Min Time (sec)</label>
            <input type="number" value="${t.minTime}" onchange="currentEditingRoutine.tasks[${i}].minTime = parseInt(this.value)">
          </div>
          <div class="input-group">
            <label>Max Time (sec)</label>
            <input type="number" value="${t.maxTime}" onchange="currentEditingRoutine.tasks[${i}].maxTime = parseInt(this.value)">
          </div>
          <div class="input-group full-width">
            <label>Skipping</label>
            <select onchange="currentEditingRoutine.tasks[${i}].skip = this.value">
              <option value="none" ${skipMode === 'none' ? 'selected' : ''}>Cannot skip</option>
              <option value="free" ${skipMode === 'free' ? 'selected' : ''}>Skip freely</option>
              <option value="gated" ${skipMode === 'gated' ? 'selected' : ''}>Skip with parent permission</option>
            </select>
          </div>
          ${r.stagesEnabled ? `<div class="input-group full-width">
            <label>Stage</label>
            <select onchange="setTaskStage(${i}, this.value)">
              <option value="">Floating (any stage)</option>
              ${Array.from({ length: r.stageCount }, (_, k) => `<option value="${k + 1}" ${t.stage === k + 1 ? 'selected' : ''}>Stage ${k + 1}</option>`).join('')}
            </select>
          </div>` : ''}
          <div class="input-group full-width">
            <button class="btn-chain-toggle ${isChained ? 'on' : ''}" ${i === 0 ? 'disabled' : ''} onclick="toggleChain(${i})">${i === 0 ? 'First task cannot be chained' : isChained ? 'Chained to previous task (tap to unchain)' : 'Chain to previous task'}</button>
          </div>
          <div class="input-group full-width img-picker-group">
            <button class="btn-choose-img" onclick="openImagePicker(${i})">Choose Image</button>
            <span class="task-img-label">${imgName}</span>
          </div>
          <button class="btn-delete-task full-width" onclick="removeTask(${i})">Delete Task</button>
        </div>
      </div>
    `;

    const header = div.querySelector('.task-header');

    header.addEventListener('click', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.closest('.drag-handle')) return;
      div.classList.toggle('expanded');
    });

    tList.appendChild(div);
  });
}

window.openImagePicker = (index) => {
  currentTaskImageIndex = index;
  const grid = document.getElementById('image-picker-grid');
  grid.innerHTML = '';
  PRELOADED_IMAGES.forEach(src => {
    const img = document.createElement('img');
    img.src = src;
    img.className = 'image-option';
    img.onclick = () => {
      currentEditingRoutine.tasks[currentTaskImageIndex].img = src;
      document.getElementById('modal-image-picker').classList.add('hidden');
      renderBuilder();
    };
    grid.appendChild(img);
  });
  document.getElementById('modal-image-picker').classList.remove('hidden');
};

document.getElementById('btn-add-task').onclick = () => {
  currentEditingRoutine.tasks.push({ name: 'New Task', minTime: 0, maxTime: 0, skip: 'none', stage: null, img: '', chained: false });
  renderBuilder();
};

// Chain helpers: a task with chained:true is glued to the task right before it.
// A "unit" is a head task plus every task chained after it; units move as one.
function getChainUnitIndices(tasks) {
  const units = [];
  tasks.forEach((t, i) => {
    if (i > 0 && t.chained && units.length) units[units.length - 1].push(i);
    else units.push([i]);
  });
  return units;
}

const MAX_STAGES = 8;

// Skip mode: 'none' | 'free' | 'gated'. Older routines stored skipBehavior (none/skip/defer).
function getSkipMode(t) {
  if (t.skip) return t.skip;
  if (t.skipBehavior === 'skip' || t.skipBehavior === 'defer') return 'free';
  return 'none';
}

// A task's stage only counts while the routine has stages on; null means floating.
function effectiveStage(routine, t) {
  return routine.stagesEnabled && t.stage ? t.stage : null;
}

// Keeps stage data consistent: chains share one stage, stages stay within the count,
// and stage-tied tasks run in stage order (floating tasks keep their positions).
function normalizeStages(routine) {
  if (!routine.stagesEnabled) return;
  const count = routine.stageCount || 2;
  const tasks = routine.tasks;
  // 1. one stage per chain (first stage found in the chain wins), clamped to the count
  getChainUnitIndices(tasks).forEach(idxs => {
    const found = idxs.map(i => tasks[i].stage).find(s => s);
    const stage = found ? Math.min(found, count) : null;
    idxs.forEach(i => { tasks[i].stage = stage; });
  });
  // 2. sort stage-tied chains into the slots tied chains already occupy
  const units = getChainUnitIndices(tasks).map(idxs => idxs.map(i => tasks[i]));
  const tiedSlots = [];
  units.forEach((u, k) => { if (u[0].stage) tiedSlots.push(k); });
  const tiedSorted = tiedSlots.map(k => units[k]).sort((a, b) => a[0].stage - b[0].stage);
  tiedSlots.forEach((k, n) => { units[k] = tiedSorted[n]; });
  routine.tasks = units.flat();
}

function isValidStageOrder(routine, tasks) {
  let last = 0;
  for (const t of tasks) {
    const s = effectiveStage(routine, t);
    if (s === null) continue;
    if (s < last) return false;
    last = s;
  }
  return true;
}

window.toggleStages = () => {
  const r = currentEditingRoutine;
  r.stagesEnabled = !r.stagesEnabled;
  if (!r.stageCount) r.stageCount = 2;
  normalizeStages(r);
  renderBuilder();
};

window.setStageCount = (n) => {
  const r = currentEditingRoutine;
  r.stageCount = n;
  normalizeStages(r);
  renderBuilder();
};

window.setTaskStage = (index, value) => {
  const r = currentEditingRoutine;
  const stage = value === '' ? null : parseInt(value);
  // a chain shares one stage, so the whole chain follows
  const unit = getChainUnitIndices(r.tasks).find(u => u.includes(index));
  unit.forEach(i => { r.tasks[i].stage = stage; });
  normalizeStages(r);
  renderBuilder();
};

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

window.toggleChain = (index) => {
  if (index === 0) return;
  const t = currentEditingRoutine.tasks[index];
  t.chained = !t.chained;
  normalizeStages(currentEditingRoutine);
  renderBuilder();
};

window.removeTask = (index) => {
  const tasks = currentEditingRoutine.tasks;
  const removed = tasks.splice(index, 1)[0];
  // The task after a removed one keeps the chain intact (or becomes a head if the removed one was a head)
  if (tasks[index] && tasks[index].chained) tasks[index].chained = !!removed.chained;
  if (tasks[0]) tasks[0].chained = false;
  renderBuilder();
};

document.getElementById('btn-save-routine').onclick = async () => {
  currentEditingRoutine.name = document.getElementById('builder-routine-name').value || 'Unnamed Routine';
  currentEditingRoutine.dayType = document.getElementById('builder-routine-daytype')?.value || 'school';
  
  if (currentEditingRoutine.tasks[0]) currentEditingRoutine.tasks[0].chained = false;
  currentEditingRoutine.tasks.forEach(t => { t.skip = getSkipMode(t); delete t.skipBehavior; });
  normalizeStages(currentEditingRoutine);
  const existingIdx = routines.findIndex(r => r.id === currentEditingRoutine.id);
  if (existingIdx >= 0) {
    currentEditingRoutine.order = routines[existingIdx].order ?? existingIdx;
    routines[existingIdx] = currentEditingRoutine;
  } else {
    currentEditingRoutine.order = routines.length;
    routines.push(currentEditingRoutine);
  }
  await dbPut('routines', currentEditingRoutine);
  switchView('parentDash');
};

// --- Data Export ---
document.getElementById('btn-export-data').onclick = () => {
  // Package both arrays into one object
  const dataToExport = {
    profiles: profiles,
    routines: routines
  };
  const jsonString = JSON.stringify(dataToExport);

  document.getElementById('data-transfer-title').textContent = 'Export Data';
  document.getElementById('data-transfer-desc').textContent = 'Copy the text below to save or transfer your routines and profiles.';
  
  const textArea = document.getElementById('data-transfer-text');
  textArea.value = jsonString;
  textArea.readOnly = true;

  const actionBtn = document.getElementById('btn-data-action');
  actionBtn.textContent = 'Copy to Clipboard';
  actionBtn.onclick = () => {
    navigator.clipboard.writeText(jsonString).then(() => {
      actionBtn.textContent = 'Copied!';
      setTimeout(() => actionBtn.textContent = 'Copy to Clipboard', 2000);
    }).catch(() => {
      alert("Clipboard access denied. Please copy the text manually.");
    });
  };

  document.getElementById('modal-data-transfer').classList.remove('hidden');
};

// --- Data Import ---
document.getElementById('btn-import-data').onclick = () => {
  document.getElementById('data-transfer-title').textContent = 'Import Data';
  document.getElementById('data-transfer-desc').textContent = 'Paste your previously exported data below. WARNING: This will overwrite all current profiles and routines.';
  
  const textArea = document.getElementById('data-transfer-text');
  textArea.value = '';
  textArea.readOnly = false;

  const actionBtn = document.getElementById('btn-data-action');
  actionBtn.textContent = 'Import & Overwrite';
  actionBtn.onclick = async () => {
    try {
      const importedData = JSON.parse(textArea.value.trim());
      
      // Basic validation to ensure the pasted data is formatted correctly
      if (!importedData.profiles || !importedData.routines) {
        throw new Error("Invalid data format.");
      }

      window.customConfirm("Overwrite all data? This cannot be undone.", async () => {
        // Clear existing data in IndexedDB
        const tx = db.transaction(['profiles', 'routines'], 'readwrite');
        tx.objectStore('profiles').clear();
        tx.objectStore('routines').clear();

        tx.oncomplete = async () => {
          // Push new data into the DB
          for (const p of importedData.profiles) await dbPut('profiles', p);
          for (const r of importedData.routines) await dbPut('routines', r);

          // Refresh in-memory arrays
          profiles = await dbGetAll('profiles');
          routines = await dbGetAll('routines');

          document.getElementById('modal-data-transfer').classList.add('hidden');
          renderParentDash();
          alert("Data imported successfully!");
        };
      });
    } catch (e) {
      alert("Error parsing data. Please make sure you pasted the exact text from an export.");
    }
  };

  document.getElementById('modal-data-transfer').classList.remove('hidden');
};

// ==========================================
// 6. Kids Hub & Modal Management
// ==========================================
function renderKidsHub() {
  let filterBar = document.getElementById('kids-hub-filter-bar');
  if (!filterBar) {
    filterBar = document.createElement('div');
    filterBar.id = 'kids-hub-filter-bar';
    filterBar.style.display = 'flex';
    filterBar.style.justifyContent = 'center';
    filterBar.style.gap = '15px';
    filterBar.style.marginBottom = '20px';
    const grid = document.getElementById('kids-routine-grid');
    grid.parentNode.insertBefore(filterBar, grid);
  }
  
  filterBar.innerHTML = `
    <button class="kid-btn ${currentDayTypeFilter === 'school' ? '' : 'tilted'}" style="margin:0; opacity: ${currentDayTypeFilter === 'school' ? '1' : '0.6'}" onclick="setKidsHubFilter('school')">School Day</button>
    <button class="kid-btn ${currentDayTypeFilter === 'free' ? '' : 'tilted'}" style="margin:0; opacity: ${currentDayTypeFilter === 'free' ? '1' : '0.6'}" onclick="setKidsHubFilter('free')">Weekend / Holiday</button>
  `;

  const grid = document.getElementById('kids-routine-grid');
  grid.innerHTML = '';
  
  routines.forEach(r => {
    const dayType = r.dayType || 'school';
    if (dayType !== currentDayTypeFilter) return;

    const card = document.createElement('div');
    card.className = 'routine-card';
    card.textContent = r.name;
    card.onclick = () => handleRoutineClick(r.id);
    grid.appendChild(card);
  });
  switchView('kidsHub');
}

window.setKidsHubFilter = (filter) => {
  currentDayTypeFilter = filter;
  renderKidsHub();
};

function handleRoutineClick(rId) {
  pendingRoutineId = rId;
  if (profiles.length === 1) {
    selectedKidsForRoutine = [profiles[0]];
    openMusicPicker();
  } else {
    selectedKidsForRoutine = [];
    const list = document.getElementById('participant-list');
    list.innerHTML = '';
    profiles.forEach(p => {
      const btn = document.createElement('button');
      btn.className = 'kid-btn';
      btn.textContent = p.name;
      btn.onclick = () => {
        if (selectedKidsForRoutine.includes(p)) {
          selectedKidsForRoutine = selectedKidsForRoutine.filter(k => k !== p);
          btn.style.opacity = '0.5';
        } else if (selectedKidsForRoutine.length < 2) {
          selectedKidsForRoutine.push(p);
          btn.style.opacity = '1';
        }
      };
      list.appendChild(btn);
    });
    document.getElementById('modal-participant').classList.remove('hidden');
  }
}

document.getElementById('btn-start-routine').onclick = () => {
  if (selectedKidsForRoutine.length > 0) {
    document.getElementById('modal-participant').classList.add('hidden');
    openMusicPicker();
  }
};
document.querySelectorAll('.close-modal').forEach(btn => {
  btn.onclick = (e) => e.target.closest('.modal').classList.add('hidden');
});

// Each child picks a song. With two children, both picks must match before Start works.
function openMusicPicker() {
  const list = document.getElementById('music-list');
  const hint = document.getElementById('music-hint');
  const startBtn = document.getElementById('btn-music-start');
  const isDual = selectedKidsForRoutine.length === 2;
  const picks = selectedKidsForRoutine.map(() => null);
  list.innerHTML = '';

  const update = () => {
    const agreed = picks.every(p => p && p === picks[0]);
    startBtn.disabled = !agreed;
    startBtn.style.opacity = agreed ? '1' : '0.5';
    if (!isDual) hint.textContent = '';
    else if (picks.some(p => !p)) hint.textContent = 'You both need to pick!';
    else hint.textContent = agreed ? 'You agree!' : 'Pick the same song!';
  };

  selectedKidsForRoutine.forEach((kid, idx) => {
    const row = document.createElement('div');
    row.style.marginBottom = '12px';
    if (isDual) {
      const name = document.createElement('h3');
      name.textContent = kid.name;
      row.appendChild(name);
    }
    const buttons = MUSIC_THEMES.map(theme => {
      const btn = document.createElement('button');
      btn.className = 'kid-btn';
      btn.textContent = theme.name;
      btn.style.opacity = '0.5';
      btn.onclick = () => {
        picks[idx] = theme.id;
        buttons.forEach(b => { b.style.opacity = b === btn ? '1' : '0.5'; });
        previewMusic(theme.id);
        update();
      };
      row.appendChild(btn);
      return btn;
    });
    list.appendChild(row);
  });

  startBtn.onclick = () => {
    stopPreview();
    currentMusic = picks[0];
    document.getElementById('modal-music').classList.add('hidden');
    startRoutineExecution();
  };

  update();
  document.getElementById('modal-music').classList.remove('hidden');
}

document.querySelector('#modal-music .close-modal').addEventListener('click', stopPreview);

window.customConfirm = (msg, onYes) => {
  const modal = document.getElementById('modal-confirm');
  document.getElementById('confirm-title').textContent = msg;
  modal.classList.remove('hidden');
  document.getElementById('btn-confirm-yes').onclick = () => { modal.classList.add('hidden'); onYes(); };
  document.getElementById('btn-confirm-no').onclick = () => { modal.classList.add('hidden'); };
};

// getUnits (optional) returns arrays of panel indices that must move together.
// onDrop receives (oldUnitIndex, newUnitIndex); without getUnits every panel is its own unit.
function enableDragAndDrop(container, onDrop, getUnits) {
  let isDragging = false;
  let dragEl = null;
  let dragStartY = 0;
  let dragStartUnit = -1;
  let dragCurrentUnit = -1;
  let units = [];
  let shiftHeight = 0;

  const buildUnits = () => {
    const panels = Array.from(container.querySelectorAll('.task-panel'));
    const groups = getUnits ? getUnits() : panels.map((_, i) => [i]);
    return groups.map(idxs => {
      const els = idxs.map(i => panels[i]);
      const top = els[0].getBoundingClientRect().top;
      const bottom = els[els.length - 1].getBoundingClientRect().bottom;
      return { idxs, els, midY: (top + bottom) / 2 };
    });
  };

  container.addEventListener('pointerdown', (e) => {
    if (!e.target.classList.contains('drag-handle')) return;

    dragEl = e.target.closest('.task-panel');
    if (!dragEl) return;

    e.preventDefault();
    dragEl.setPointerCapture(e.pointerId);
    isDragging = true;
    dragStartY = e.clientY;

    units = buildUnits();
    dragStartUnit = units.findIndex(u => u.els.includes(dragEl));
    dragCurrentUnit = dragStartUnit;

    const dragEls = units[dragStartUnit].els;
    const firstRect = dragEls[0].getBoundingClientRect();
    const lastRect = dragEls[dragEls.length - 1].getBoundingClientRect();
    const mt = parseFloat(getComputedStyle(dragEls[0]).marginTop) || 0;
    const mb = parseFloat(getComputedStyle(dragEls[dragEls.length - 1]).marginBottom) || 0;
    shiftHeight = (lastRect.bottom - firstRect.top) + mt + mb;

    dragEls.forEach(el => el.classList.add('dragging'));
  });

  container.addEventListener('pointermove', (e) => {
    if (!isDragging || !dragEl) return;

    const deltaY = e.clientY - dragStartY;
    units[dragStartUnit].els.forEach(el => el.style.transform = `translateY(${deltaY}px)`);

    const pointerY = e.clientY;
    let newUnit = dragStartUnit;

    units.forEach((u, ui) => {
      if (ui === dragStartUnit) return;
      if (dragStartUnit < ui && pointerY > u.midY) newUnit = Math.max(newUnit, ui);
      if (dragStartUnit > ui && pointerY < u.midY) newUnit = Math.min(newUnit, ui);
    });

    units.forEach((u, ui) => {
      if (ui === dragStartUnit) return;
      let shift = 0;
      if (ui > dragStartUnit && ui <= newUnit) shift = -shiftHeight;
      else if (ui < dragStartUnit && ui >= newUnit) shift = shiftHeight;
      u.els.forEach(el => el.style.transform = `translateY(${shift}px)`);
    });

    dragCurrentUnit = newUnit;
  });

  const stopDrag = (e) => {
    if (!isDragging || !dragEl) return;
    isDragging = false;
    dragEl.releasePointerCapture(e.pointerId);

    units.forEach(u => u.els.forEach(el => {
      el.classList.remove('dragging');
      el.style.transform = '';
    }));

    const from = dragStartUnit, to = dragCurrentUnit;
    dragEl = null;
    units = [];

    if (from !== to) onDrop(from, to);
  };

  container.addEventListener('pointerup', stopDrag);
  container.addEventListener('pointercancel', stopDrag);
}

function setupEventListeners() {
  // 1. Task Builder Drag and Drop
  const builderList = document.getElementById('builder-task-list');
  if (builderList) {
    enableDragAndDrop(builderList, (oldUnit, newUnit) => {
      // Move a whole chain at once; chains can only land between other chains
      const tasks = currentEditingRoutine.tasks;
      const units = getChainUnitIndices(tasks).map(idxs => idxs.map(i => tasks[i]));
      const moved = units.splice(oldUnit, 1)[0];
      units.splice(newUnit, 0, moved);
      const reordered = units.flat();
      if (!isValidStageOrder(currentEditingRoutine, reordered)) {
        showToast('Stage tasks must stay in stage order');
        return;
      }
      currentEditingRoutine.tasks = reordered;
      renderBuilder();
    }, () => getChainUnitIndices(currentEditingRoutine.tasks));
  }

  // 2. Parent Dashboard Routine Drag and Drop
  const parentRoutineList = document.getElementById('parent-routine-list');
  if (parentRoutineList) {
    enableDragAndDrop(parentRoutineList, async (oldIndex, newIndex) => {
      // Reorder the array in memory
      const movedRoutine = routines.splice(oldIndex, 1)[0];
      routines.splice(newIndex, 0, movedRoutine);
      
      // Update the 'order' property for all routines to match their new array index
      const dbUpdates = routines.map((r, idx) => {
        r.order = idx;
        return dbPut('routines', r); 
      });
      
      // Run all IndexedDB saves concurrently
      await Promise.all(dbUpdates);
      
      // Commit changes to DOM
      renderParentDash(); 
    });
  }
}

// ==========================================
// 7. Routine Execution (The Core Engine)
// ==========================================
// Gates sit between stages: gate k separates stage k from stage k+1. Each gate is an entry in the
// routine's queue (one spot on the map) that the engine passes automatically on reaching it.
function buildQueueWithGates(routine) {
  const tasks = routine.tasks;
  if (!routine.stagesEnabled) return [...tasks];
  const count = routine.stageCount || 2;
  const out = [];
  let level = 1;
  tasks.forEach(t => {
    const s = effectiveStage(routine, t);
    if (s && s > level) {
      for (let k = level; k < s; k++) out.push({ gate: true, stage: k, name: 'Gate' });
      level = s;
    }
    out.push(t);
  });
  for (let k = level; k < count; k++) out.push({ gate: true, stage: k, name: 'Gate' });
  return out;
}

// ==========================================
// 7a. Routine Map (per child, lives inside that child's partition)
// ==========================================
const MAP_CELL_W = 120;
const MAP_CELL_H = 146;   // tall enough for a label that wraps onto three lines
const MAP_R = 38;
const MAP_WAIST = 36;   // connector width between chained tasks (narrower than a node = peanut waist)
const MAP_IMG_R = 38;   // images fill the whole task circle
const MAP_PAD = 4;
const MAP_MIN_SCALE = 0.45;
const MAP_LABEL_ROOM = 60;   // rough extra height for the labels under the last row, when choosing columns
const MAP_MAX_SCALE = 2.2;   // big screens (tablets) may blow the map up quite a bit
const MAP_CLOUD_GAP = 66;   // chained clouds overlap a little so they read as one cloud bank
const MAP_CHAIN_GAP = 72;   // chained tasks are drawn this far apart (near-overlapping circles = peanut), whatever their grid spots
const MAP_STAGE_COLORS = ['#8e66bc', '#de8a45', '#60bba9', '#dd3938', '#2196f3', '#c2418a', '#7cb342', '#fbc02d'];
const MAP_BORDER = 3;   // thin outline around stage-tied tasks
const MAP_BG = '#0d3b66';
const MAP_FLOAT_LIFT = 36;   // how high a dragged floating task rises over a gate
const MAP_HOVER_INNER = 72;  // closer than this to a gate: the cloud is over it, fully lifted, and nothing rearranges
const MAP_HOVER_OUTER = 120; // it starts rising from this distance
const MAP_TEAR = 70;        // a skippable task pulled this far off the path tears loose (and the bin appears)
const MAP_LEAN = 0.2;       // how far a task leans toward the finger when it is held on the path
const MAP_LEAN_MAX = 14;
const MAP_IRON = '#18222d';   // wrought-iron black of the gates
const MAP_PATH_NEUTRAL = '#8ed3f5';
const mixHex = (a, b, t) => {   // t = share of b
  const p = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join('');
};
const stageColor = (n) => MAP_STAGE_COLORS[(n - 1) % MAP_STAGE_COLORS.length];
const MAP_CLOUD = '<rect x="-36" y="-2" width="72" height="34" rx="17"/><circle cx="-18" cy="-8" r="20"/><circle cx="6" cy="-16" r="24"/><circle cx="26" cy="-2" r="16"/>';
let mapUid = 0;

const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

class RoutineMap {
  constructor(inst) {
    this.inst = inst;
    this.uid = ++mapUid;
    this.isOpen = false;
    this.drag = null;
    this.m = null;

    this.el = document.createElement('div');
    this.el.className = 'map-overlay';
    this.el.innerHTML = `
      <div class="map-topbar">
        <div class="map-title">Map</div>
        <div class="map-actions">
          <button class="kid-btn map-mini btn-map-deleted hidden">Deleted</button>
          <button class="kid-btn map-mini btn-map-add">+ Task</button>
          <button class="kid-btn map-mini btn-map-close">Close</button>
        </div>
      </div>
      <div class="map-scroll"><svg class="map-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
      <div class="map-trash hidden" title="Drop here to remove">
        <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/><path d="M10 10v6"/><path d="M14 10v6"/></svg>
      </div>
      <div class="map-panel hidden"></div>`;
    this.scroll = this.el.querySelector('.map-scroll');
    this.svg = this.el.querySelector('.map-svg');
    this.trash = this.el.querySelector('.map-trash');
    this.panel = this.el.querySelector('.map-panel');
    this.deletedBtn = this.el.querySelector('.btn-map-deleted');
    this.el.querySelector('.btn-map-close').onclick = () => this.close();
    this.el.querySelector('.btn-map-add').onclick = () => window.openParentGate(() => this.showAddForm());
    this.deletedBtn.onclick = () => this.openDeleted();

    this.svg.addEventListener('pointerdown', (e) => this.onDown(e));
    this.svg.addEventListener('pointermove', (e) => this.onMove(e));
    this.svg.addEventListener('pointerup', (e) => this.onUp(e));
    this.svg.addEventListener('pointercancel', (e) => this.onCancel(e));
    // Touching a movable task must not start a page scroll (that would cancel the drag).
    // Has to be decided at touchstart, before the map redraws and removes the touched element.
    this.svg.addEventListener('touchstart', (e) => {
      if (e.target.closest && e.target.closest('.map-node.movable')) e.preventDefault();
    }, { passive: false });
    this.cols = 3;
    this.scale = 1;
    this.pad = MAP_PAD;
    this.curView = null;
    // hidden text used to measure how wide a label really is (font and all), so wrapping fits the pill exactly
    this.wcache = new Map();
    const ns = 'http://www.w3.org/2000/svg';
    this.measureSvg = document.createElementNS(ns, 'svg');
    this.measureSvg.setAttribute('class', 'map-measure');
    this.measureText = document.createElementNS(ns, 'text');
    this.measureSvg.appendChild(this.measureText);
    this.el.appendChild(this.measureSvg);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { this.wcache.clear(); if (this.isOpen && !this.drag) this.refresh(); });
    }
    // refit when the available space changes (rotation, split screen)
    if (window.ResizeObserver) {
      new ResizeObserver(() => { if (this.isOpen && !this.drag) this.refresh(); }).observe(this.scroll);
    }
  }

  open() {
    this.isOpen = true;
    this.inst.container.appendChild(this.el);
    this.m = this.buildModel();
    this.updateDeletedBtn();
    this.refresh();
  }

  close() {
    this.isOpen = false;
    this.drag = null;
    this.closePanel();
    this.el.remove();
  }

  updateDeletedBtn() {
    const n = this.inst.deleted.length;
    this.deletedBtn.classList.toggle('hidden', n === 0);
    this.deletedBtn.textContent = `Deleted (${n})`;
  }

  closePanel() {
    this.panel.classList.add('hidden');
    this.panel.innerHTML = '';
  }

  hideTrash() {
    this.trash.classList.add('hidden');
    this.trash.classList.remove('over');
  }

  // Full path: finished tasks, the current task, then upcoming tasks.
  // Tasks glued together by "chained" form a unit that always moves as one.
  buildModel() {
    const inst = this.inst;
    const seq = [];
    inst.done.forEach(d => seq.push({ task: d.task, state: d.status }));
    if (inst.currentTask) seq.push({ task: inst.currentTask, state: 'current' });
    inst.queue.forEach(t => seq.push({ task: t, state: 'upcoming' }));
    seq.forEach((e, i) => { e.key = i; e.isGate = !!e.task.gate; });

    const units = [];
    seq.forEach((e, i) => {
      if (i > 0 && e.task.chained) units[units.length - 1].push(e);
      else units.push([e]);
    });

    // Locked: everything up to the last chain that already has finished/skipped/passed tasks in it.
    // The current task (and its chain, if it leads it) can be reordered like any upcoming task.
    let fixedCount = 0;
    let acc = 0;
    for (const u of units) {
      acc += u.length;
      if (u[0].state !== 'current' && u[0].state !== 'upcoming') fixedCount = acc;
    }
    const fixed = seq.slice(0, fixedCount);
    const movable = units.filter(u => u[0].key >= fixedCount);
    return { seq, fixed, movable, total: seq.length };
  }

  // Winding path: spots run left-to-right, then right-to-left on the next row, and so on.
  spot(k) {
    const cols = this.cols;
    const row = Math.floor(k / cols), pos = k % cols;
    const col = row % 2 === 0 ? pos : cols - 1 - pos;
    return {
      x: col * MAP_CELL_W + MAP_CELL_W / 2,
      y: row * MAP_CELL_H + MAP_CELL_H / 2 + (k % 2 === 0 ? -8 : 8)
    };
  }

  toSvg(e) {
    const pt = this.svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(this.svg.getScreenCTM().inverse());
  }

  // ---------- drag and drop ----------
  onDown(e) {
    if (this.drag) return;
    const node = e.target.closest('.map-node.movable');
    if (!node) return;
    const key = parseInt(node.dataset.key);
    const m = this.m;
    const unitIdx = m.movable.findIndex(u => u.some(en => en.key === key));
    if (unitIdx < 0) {
      // Locked in place (part of its chain is already behind us), but it can still be thrown away if skippable freely.
      const entry = m.fixed.find(en => en.key === key);
      if (!entry || !this.isLockedDeletable(entry)) return;
      e.preventDefault();
      this.svg.setPointerCapture(e.pointerId);
      this.drag = { pointerId: e.pointerId, locked: true, entry, key, origBase: key,
                    startPt: this.toSvg(e), delta: { x: 0, y: 0 }, deletable: true, overTrash: false,
                    torn: false, lean: { x: 0, y: 0 }, view: this.curView };
      return;
    }
    e.preventDefault();
    this.svg.setPointerCapture(e.pointerId);

    const unit = m.movable[unitIdx];
    const sizesBefore = m.movable.slice(0, unitIdx).reduce((n, u) => n + u.length, 0);
    this.drag = {
      pointerId: e.pointerId,
      unitIdx,
      offsetInUnit: unit.findIndex(en => en.key === key),
      origBase: m.fixed.length + sizesBefore,
      startPt: this.toSvg(e),
      delta: { x: 0, y: 0 },
      target: unitIdx,
      // only tasks (and whole chains) that can be skipped without permission can be dropped on the bin
      deletable: unit.every(en => getSkipMode(en.task) === 'free'),
      overTrash: false,
      torn: false,
      lean: { x: 0, y: 0 },
      path: this.buildPath()
    };
    if (this.drag.path) this.drag.s = this.drag.path.spotS[this.drag.origBase + this.drag.offsetInUnit];
    this.drag.view = this.curView;
    // No redraw here: replacing the touched element now would stop the browser's touchstart from
    // reaching us, and the page would scroll instead of drag. The first pointermove redraws.
  }

  // ---- the path as a curve that tasks slide along ----
  buildPath() {
    const N = this.m.total;
    if (N < 2) return null;
    const spots = Array.from({ length: N }, (_, k) => this.spot(k));
    const pts = [spots[0]], cum = [0], spotS = [0];
    for (let i = 0; i < N - 1; i++) {
      const p0 = spots[i - 1] || spots[i], p1 = spots[i], p2 = spots[i + 1], p3 = spots[i + 2] || p2;
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      for (let k = 1; k <= 24; k++) {
        const t = k / 24, u = 1 - t;
        const q = {
          x: u * u * u * p1.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p2.x,
          y: u * u * u * p1.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p2.y
        };
        const prev = pts[pts.length - 1];
        cum.push(cum[cum.length - 1] + Math.hypot(q.x - prev.x, q.y - prev.y));
        pts.push(q);
      }
      spotS.push(cum[cum.length - 1]);
    }
    return { pts, cum, spotS, L: cum[cum.length - 1] };
  }

  pointAt(path, s) {
    s = Math.max(0, Math.min(path.L, s));
    let lo = 0, hi = path.cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (path.cum[mid] <= s) lo = mid; else hi = mid; }
    const span = path.cum[hi] - path.cum[lo] || 1;
    const t = (s - path.cum[lo]) / span;
    return { x: path.pts[lo].x + (path.pts[hi].x - path.pts[lo].x) * t, y: path.pts[lo].y + (path.pts[hi].y - path.pts[lo].y) * t };
  }

  // Closest point on the path to p. Prefers the stretch near where we were (sPrev) so a task doesn't jump
  // to the next row of the winding path while the finger passes between two rows.
  nearestOnPath(path, p, sPrev) {
    let best = null, bestNear = null;
    for (let i = 0; i < path.pts.length - 1; i++) {
      const a = path.pts[i], b = path.pts[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
      const x = a.x + dx * t, y = a.y + dy * t;
      const dist = Math.hypot(p.x - x, p.y - y);
      const s = path.cum[i] + (path.cum[i + 1] - path.cum[i]) * t;
      const cand = { s, x, y, dist };
      if (!best || dist < best.dist) best = cand;
      if (Math.abs(s - sPrev) <= 230 && (!bestNear || dist < bestNear.dist)) bestNear = cand;
    }
    return (bestNear && bestNear.dist <= best.dist + 45) ? bestNear : best;
  }

  // Next point along the path (direction +1 / -1) that is exactly `gap` away from the point at s0.
  advanceAlong(path, s0, dir, gap) {
    const p0 = this.pointAt(path, s0);
    let s = s0, prevS = s0;
    for (let i = 0; i < 400; i++) {
      prevS = s;
      s += dir * 1.5;
      if (s <= 0 || s >= path.L) return Math.max(0, Math.min(path.L, s));
      const p = this.pointAt(path, s);
      if (Math.hypot(p.x - p0.x, p.y - p0.y) >= gap) return (s + prevS) / 2;
    }
    return s;
  }

  // Lean toward the finger: a rubber-band feel for a task that is held on its track.
  leanVec(from, to) {
    let x = (to.x - from.x) * MAP_LEAN, y = (to.y - from.y) * MAP_LEAN;
    const len = Math.hypot(x, y);
    if (len > MAP_LEAN_MAX) { x = x / len * MAP_LEAN_MAX; y = y / len * MAP_LEAN_MAX; }
    return { x, y };
  }

  // A skippable task pulled far from its track tears loose and the bin appears; it re-attaches if brought back.
  updateTear(d, dist, e) {
    if (d.deletable) {
      if (!d.torn && dist > MAP_TEAR) d.torn = true;
      else if (d.torn && dist < MAP_TEAR * 0.6) d.torn = false;
    } else {
      d.torn = false;
    }
    if (d.torn) {
      this.trash.classList.remove('hidden');
      const tr = this.trash.getBoundingClientRect(), pad = 14;
      d.overTrash = e.clientX >= tr.left - pad && e.clientX <= tr.right + pad &&
                    e.clientY >= tr.top - pad && e.clientY <= tr.bottom + pad;
      this.trash.classList.toggle('over', d.overTrash);
    } else {
      d.overTrash = false;
      this.hideTrash();
    }
  }

  onMove(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    const m = this.m;
    const pt = this.toSvg(e);
    d.delta = { x: pt.x - d.startPt.x, y: pt.y - d.startPt.y };

    // where the grabbed task started, and where the finger alone would put it
    const o = this.spot(d.locked ? d.key : d.origBase + d.offsetInUnit);
    const free = { x: o.x + d.delta.x, y: o.y + d.delta.y };

    if (d.locked || !d.path) {
      // cannot slide anywhere: it stays put, leaning toward the finger, until it is pulled far enough to tear off
      this.updateTear(d, Math.hypot(d.delta.x, d.delta.y), e);
      d.lean = this.leanVec(o, free);
      this.refresh();
      return;
    }

    const proj = this.nearestOnPath(d.path, free, d.s);
    this.updateTear(d, proj.dist, e);
    d.draggedStage = d.draggedStage || 0;
    if (d.torn) {
      // off the track: it follows the finger freely, and the ordering snaps back to how it was
      d.target = d.unitIdx;
      d.blockedGate = null;
      d.blockT0 = 0;
      this.refresh();
      return;
    }

    // which spot is nearest, going by where the finger projects onto the path?
    const gc = { x: proj.x, y: proj.y };
    let nearest = 0, best = Infinity;
    for (let k = 0; k < m.total; k++) {
      const s = this.spot(k);
      const dist = (s.x - gc.x) ** 2 + (s.y - gc.y) ** 2;
      if (dist < best) { best = dist; nearest = k; }
    }
    const wantedStart = nearest - d.offsetInUnit;

    // choose the insertion point (between other units) whose start spot is closest
    // A stage-tied task must stay between its stage's gates; floating tasks may land anywhere (gates let them pass).
    const others = m.movable.filter((_, i) => i !== d.unitIdx);
    const dragged = m.movable[d.unitIdx];
    const stageOn = !!this.inst.routine.stagesEnabled;
    const draggedStage = stageOn ? (dragged[0].task.stage || 0) : 0;
    let start = m.fixed.length, gatesBefore = m.fixed.filter(e => e.isGate).length;
    let bestT = d.target, bestDiff = Infinity;
    let wishT = 0, wishDiff = Infinity, allowedMin = null, allowedMax = null;
    for (let t = 0; t <= others.length; t++) {
      const allowed = !draggedStage || gatesBefore + 1 === draggedStage;
      const diff = Math.abs(start - wantedStart);
      if (diff < wishDiff) { wishDiff = diff; wishT = t; }
      if (allowed) { if (allowedMin === null) allowedMin = t; allowedMax = t; }
      if (allowed && diff < bestDiff) { bestDiff = diff; bestT = t; }
      if (t < others.length) {
        start += others[t].length;
        if (others[t][0].isGate) gatesBefore++;
      }
    }
    // A floating task that is over a gate hovers above it: the gate stays where it is, nothing rearranges.
    // Only once the cloud is past the gate does the order update (the gate then steps back one spot).
    let hoverGate = false;
    if (stageOn && !draggedStage) {
      [...m.fixed, ...this.arrangedUnits().flat()].forEach((en, i) => {
        if (!en.isGate || en.state === 'gate') return;
        const sp = this.spot(i);
        if (Math.hypot(sp.x - gc.x, sp.y - gc.y) < MAP_HOVER_INNER) hoverGate = true;
      });
    }
    if (!hoverGate) d.target = bestT;

    // On the track the task can only slide within the range it may actually land in (a stage-tied task stops at its gate).
    const startOf = (t) => m.fixed.length + others.slice(0, t).reduce((n, u) => n + u.length, 0);
    const loIdx = startOf(allowedMin === null ? 0 : allowedMin) + d.offsetInUnit;
    const hiIdx = startOf(allowedMax === null ? others.length : allowedMax) + d.offsetInUnit;
    const lo = d.path.spotS[Math.min(loIdx, m.total - 1)], hi = d.path.spotS[Math.min(hiIdx, m.total - 1)];
    d.s = Math.max(lo, Math.min(hi, proj.s));
    d.lean = this.leanVec(this.pointAt(d.path, d.s), free);
    // Where the finger wants to put it is outside its stage: remind the child by lighting up the gate in the way.
    d.draggedStage = draggedStage;
    d.blockedGate = null;
    if (draggedStage && allowedMin !== null && (wishT > allowedMax || wishT < allowedMin)) {
      const gateStage = wishT > allowedMax ? draggedStage : draggedStage - 1;
      const g = m.seq.find(en => en.isGate && en.task.stage === gateStage);
      if (g) d.blockedGate = g.key;
    }
    if (d.blockedGate !== null) {
      if (!d.blockT0) d.blockT0 = performance.now();
      this.startGateFx();
    } else {
      d.blockT0 = 0;
    }

    // edge auto-scroll
    const r = this.scroll.getBoundingClientRect();
    if (e.clientY < r.top + 50) this.scroll.scrollTop -= 10;
    else if (e.clientY > r.bottom - 50) this.scroll.scrollTop += 10;

    this.refresh();
  }

  onCancel(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    this.drag = null;
    this.hideTrash();
    this.refresh();
  }

  onUp(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    if (d.locked) {
      const removing = d.overTrash;
      this.drag = null;
      this.hideTrash();
      if (removing) this.deleteSingle(d.entry);
      this.m = this.buildModel();
      this.updateDeletedBtn();
      this.refresh();
      return;
    }
    const units = this.arrangedUnits();
    const draggedUnit = this.m.movable[d.unitIdx];
    const removing = d.deletable && d.overTrash;
    this.drag = null;
    this.hideTrash();
    if (removing) this.deleteUnit(draggedUnit);
    else this.commit(units);
    this.m = this.buildModel();
    this.updateDeletedBtn();
    this.refresh();
  }

  // ---------- delete / revive / add ----------
  // A task that cannot move (it belongs to a chain that is already partly behind us) but may be skipped freely.
  isLockedDeletable(entry) {
    return !entry.isGate && this.m.fixed.includes(entry) &&
           (entry.state === 'current' || entry.state === 'upcoming') &&
           getSkipMode(entry.task) === 'free';
  }

  // Delete just this one task (used for locked chain members). The rest of its chain stays together.
  deleteSingle(entry) {
    const inst = this.inst;
    const task = entry.task;
    const hadCurrent = task === inst.currentTask;
    const idx = inst.queue.indexOf(task);
    if (idx >= 0) {
      const next = inst.queue[idx + 1];
      if (next && next.chained) next.chained = !!task.chained;   // same rule as the builder: the chain closes up
      inst.queue.splice(idx, 1);
    }
    task.chained = false;   // comes back as a stand-alone task if revived
    inst.deleted.push([task]);
    if (hadCurrent) {
      inst.currentTask = null;
      inst.isPaused = false;
      inst.advanceTask();
    }
    saveSessionState();
  }

  deleteUnit(unit) {
    const inst = this.inst;
    const tasks = unit.map(e => e.task);
    const hadCurrent = tasks.includes(inst.currentTask);
    inst.queue = inst.queue.filter(t => !tasks.includes(t));
    inst.deleted.push(tasks);
    if (hadCurrent) {
      // the active task was removed: carry on with whatever comes next (nothing is recorded as done)
      inst.currentTask = null;
      inst.isPaused = false;
      inst.advanceTask();
    }
    saveSessionState();
  }

  // Index in the queue where a new/revived task of this stage may go: the end of its stage's zone
  // (floating: the end of the queue). Never inside a chain and never in a zone already passed. -1 = nowhere.
  findInsertIndex(stage) {
    const inst = this.inst;
    const useStage = inst.routine.stagesEnabled ? stage : null;
    const m = this.buildModel();
    const locked = m.fixed.filter(e => e.state === 'upcoming').length;
    let gates = inst.done.filter(d => d.task.gate).length;
    let best = -1;
    for (let i = locked; i <= inst.queue.length; i++) {
      const insideChain = inst.queue[i] && inst.queue[i].chained;
      if (!insideChain && (!useStage || gates + 1 === useStage)) best = i;
      if (i < inst.queue.length && inst.queue[i].gate) gates++;
    }
    return best;
  }

  insertUnit(tasks, stage) {
    const idx = this.findInsertIndex(stage);
    if (idx < 0) return false;
    this.inst.queue.splice(idx, 0, ...tasks);
    saveSessionState();
    this.m = this.buildModel();
    this.refresh();
    return true;
  }

  openDeleted() {
    const inst = this.inst;
    const rows = inst.deleted.map((tasks, i) => {
      const stage = inst.routine.stagesEnabled ? (tasks[0].stage || null) : null;
      const ok = this.findInsertIndex(stage) >= 0;
      const thumb = tasks[0].img
        ? `<img class="map-thumb" src="${escHtml(tasks[0].img)}" alt="">`
        : `<span class="map-thumb map-thumb-letter">${escHtml(String(tasks[0].name || '?').charAt(0).toUpperCase())}</span>`;
      return `<div class="map-row">${thumb}<span class="map-row-name">${escHtml(tasks.map(t => t.name).join(' + '))}</span>
        ${ok ? `<button class="kid-btn map-mini" data-revive="${i}">Bring back</button>` : '<span class="map-row-note">Stage passed</span>'}</div>`;
    }).join('');
    this.panel.innerHTML = `
      <div class="map-panel-head"><div class="map-title">Deleted</div><button class="kid-btn map-mini btn-panel-back">Back</button></div>
      ${rows || '<p class="map-empty">Nothing deleted</p>'}`;
    this.panel.classList.remove('hidden');
    this.panel.querySelector('.btn-panel-back').onclick = () => this.closePanel();
    this.panel.querySelectorAll('[data-revive]').forEach(btn => {
      btn.onclick = () => this.reviveUnit(parseInt(btn.dataset.revive));
    });
  }

  reviveUnit(i) {
    const tasks = this.inst.deleted[i];
    const stage = this.inst.routine.stagesEnabled ? (tasks[0].stage || null) : null;
    if (!this.insertUnit(tasks, stage)) return;
    this.inst.deleted.splice(i, 1);
    saveSessionState();
    this.updateDeletedBtn();
    if (this.inst.deleted.length) this.openDeleted(); else this.closePanel();
  }

  // Shown after the parent gate has been passed.
  showAddForm() {
    const inst = this.inst;
    const stagesOn = !!inst.routine.stagesEnabled;
    let stageOptions = '<option value="">Floating (any stage)</option>';
    if (stagesOn) {
      for (let k = 1; k <= (inst.routine.stageCount || 2); k++) {
        if (this.findInsertIndex(k) >= 0) stageOptions += `<option value="${k}">Stage ${k}</option>`;
      }
    }
    const images = PRELOADED_IMAGES.map(src => `<img class="map-pick" data-src="${escHtml(src)}" src="${escHtml(src)}" alt="">`).join('');
    this.panel.innerHTML = `
      <div class="map-panel-head"><div class="map-title">New task</div><button class="kid-btn map-mini btn-panel-back">Cancel</button></div>
      <div class="map-form">
        <label>Name</label><input type="text" class="add-name" maxlength="40" placeholder="Task name">
        <label>Image (optional)</label><div class="map-pick-grid">${images}</div>
        <div class="map-form-row">
          <div><label>Min time (sec)</label><input type="number" class="add-min" value="0" min="0"></div>
          <div><label>Max time (sec)</label><input type="number" class="add-max" value="0" min="0"></div>
        </div>
        ${stagesOn ? `<label>Stage</label><select class="add-stage">${stageOptions}</select>` : ''}
        <label>Skipping</label>
        <select class="add-skip">
          <option value="none">Cannot skip</option>
          <option value="free">Skip freely</option>
          <option value="gated">Skip with parent permission</option>
        </select>
        <div class="map-form-buttons">
          <button class="kid-btn map-mini btn-add-once">Just this time</button>
          <button class="kid-btn map-mini btn-add-perm">Add permanently</button>
        </div>
      </div>`;
    this.panel.classList.remove('hidden');
    let chosenImg = '';
    this.panel.querySelectorAll('.map-pick').forEach(img => {
      img.onclick = () => {
        const already = img.classList.contains('selected');
        this.panel.querySelectorAll('.map-pick').forEach(i => i.classList.remove('selected'));
        chosenImg = already ? '' : img.dataset.src;
        if (!already) img.classList.add('selected');
      };
    });
    this.panel.querySelector('.btn-panel-back').onclick = () => this.closePanel();

    const build = () => {
      const nameEl = this.panel.querySelector('.add-name');
      const name = nameEl.value.trim();
      if (!name) { nameEl.classList.add('invalid'); nameEl.focus(); return null; }
      const stageEl = this.panel.querySelector('.add-stage');
      return {
        name,
        img: chosenImg,
        minTime: Math.max(0, parseInt(this.panel.querySelector('.add-min').value) || 0),
        maxTime: Math.max(0, parseInt(this.panel.querySelector('.add-max').value) || 0),
        skip: this.panel.querySelector('.add-skip').value,
        stage: stageEl && stageEl.value ? parseInt(stageEl.value) : null,
        chained: false
      };
    };
    this.panel.querySelector('.btn-add-once').onclick = () => {
      const task = build();
      if (!task) return;
      if (this.insertUnit([task], task.stage)) { this.closePanel(); showToast('Task added'); }
    };
    this.panel.querySelector('.btn-add-perm').onclick = () => {
      const task = build();
      if (!task) return;
      if (!this.insertUnit([task], task.stage)) return;
      // also add it to the saved routine so it shows up every time
      const saved = routines.find(r => r.id === inst.routine.id);
      if (saved) {
        saved.tasks.push({ ...task });
        normalizeStages(saved);
        dbPut('routines', saved);
      }
      this.closePanel();
      showToast('Task added permanently');
    };
  }

  arrangedUnits() {
    const m = this.m;
    if (!this.drag || this.drag.locked) return m.movable;
    const others = m.movable.filter((_, i) => i !== this.drag.unitIdx);
    others.splice(this.drag.target, 0, m.movable[this.drag.unitIdx]);
    return others;
  }

  commit(units) {
    const inst = this.inst;
    const locked = this.m.fixed.filter(e => e.state === 'current' || e.state === 'upcoming').map(e => e.task);
    const order = [...locked, ...units.flat().map(e => e.task)];
    if (order[0] === inst.currentTask) {
      inst.queue = order.slice(1);
      saveSessionState();
    } else {
      // another task is now first, so it becomes the active one
      inst.queue = order;
      inst.switchCurrent();
    }
  }

  // ---------- drawing (flat style) ----------
  colors(entry) {
    return { fill: entry.state === 'skipped' ? '#cbd5e1' : '#ffffff' };
  }

  defsSvg() {
    const u = this.uid;
    return `<defs>
      <clipPath id="mapclip-${u}" clipPathUnits="userSpaceOnUse"><circle r="${MAP_IMG_R}"/></clipPath>
      <clipPath id="mapcloud-${u}" clipPathUnits="userSpaceOnUse">${MAP_CLOUD}</clipPath>
      <filter id="mapgoo-${u}" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b"/>
        <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"/>
      </filter>
    </defs>`;
  }

  // body of one task (border layer = stage colour outline, fill layer = flat colour)
  shapeSvg(item, layer) {
    const isBorder = layer === 'border';
    const paint = isBorder ? item.border : this.colors(item.entry).fill;
    const grow = isBorder ? (item.borderW || MAP_BORDER) : 0;
    const body = item.cloud
      ? `<g fill="${paint}">${MAP_CLOUD}</g>`
      : `<circle r="${MAP_R + grow}" fill="${paint}"/>`;
    return `<g transform="translate(${item.c.x} ${item.c.y})">${body}</g>`;
  }

  // the bridge between two chained tasks
  linkSvg(item, prev, layer) {
    const isBorder = layer === 'border';
    const color = isBorder ? item.border : this.colors(item.entry).fill;
    const w = MAP_WAIST + (isBorder ? (item.borderW || MAP_BORDER) * 2 : 0);
    return `<line x1="${prev.c.x}" y1="${prev.c.y}" x2="${item.c.x}" y2="${item.c.y}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
  }

  labelSvg(text, y, dx = 0, small = false, pill = '#0d3b66') {
    const w = text.length * (small ? 6.6 : 7.5) + 14;
    return `<rect x="${dx - w / 2}" y="${y - 15}" width="${w}" height="21" rx="10.5" fill="${pill}" fill-opacity="${pill === '#0d3b66' ? 0.92 : 1}" pointer-events="none"/>
      <text class="map-label ${small ? 'small' : ''}" x="${dx}" y="${y}" text-anchor="middle">${escHtml(text)}</text>`;
  }

  textWidth(text, small) {
    const key = (small ? 's|' : 'n|') + text;
    let w = this.wcache.get(key);
    if (w === undefined) {
      this.measureText.setAttribute('class', 'map-label' + (small ? ' small' : ''));
      this.measureText.textContent = text;
      w = this.measureText.getComputedTextLength ? this.measureText.getComputedTextLength() : 0;
      if (!(w > 0)) return text.length * (small ? 6.6 : 7.5);   // not on screen yet: estimate, don't remember it
      this.wcache.set(key, w);
    }
    return w;
  }

  // Break a name into lines that fit maxW (words stay whole unless one word alone is too wide). Max 4 lines.
  wrapText(name, maxW, small) {
    const words = String(name).split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = [];
    let cur = '';
    const breakWord = (word) => {
      let rest = word;
      while (this.textWidth(rest, small) > maxW && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && this.textWidth(rest.slice(0, cut), small) > maxW) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      return rest;
    };
    words.forEach(word => {
      if (cur && this.textWidth(cur + ' ' + word, small) <= maxW) { cur += ' ' + word; return; }
      if (cur) lines.push(cur);
      cur = this.textWidth(word, small) > maxW ? breakWord(word) : word;
    });
    if (cur) lines.push(cur);
    if (lines.length > 4) {
      lines.length = 4;
      let last = lines[3];
      while (last.length > 1 && this.textWidth(last + '…', small) > maxW) last = last.slice(0, -1);
      lines[3] = last + '…';
    }
    return lines;
  }

  // Where a task's label goes: its lines, the pill around them, and how far it reaches above/below the task centre.
  labelLayout(item) {
    const name = String(item.entry.task.name || '');
    const middle = !!item.labelMiddle;   // chained task with neighbours on both sides: little room, so narrower and smaller
    const lines = this.wrapText(name, middle ? 52 : 98, middle);
    const lh = middle ? 14 : 16;
    const w = Math.max(...lines.map(l => this.textWidth(l, middle))) + 14;
    const n = lines.length;
    const first = item.labelAbove ? -(MAP_R + 16) - (n - 1) * lh : MAP_R + 24;
    return { lines, lh, w, dx: item.labelDx || 0, first, top: first - 15, bottom: first + (n - 1) * lh + 6, small: middle };
  }

  // Keep labels off other tasks, gates and each other: if the default spot collides, try the other side / a sideways nudge.
  avoidLabelCollisions(items) {
    const circles = [], boxes = [];
    items.forEach(it => {
      if (it.entry.isGate) {
        boxes.push({ x0: it.c.x - 40, x1: it.c.x + 40, y0: it.c.y - 36, y1: it.c.y + 34 });
        boxes.push({ x0: it.c.x - 36, x1: it.c.x + 36, y0: it.c.y + MAP_R + 9, y1: it.c.y + MAP_R + 31 });   // its own tag
      } else {
        circles.push({ it, x: it.c.x, y: it.c.y, r: (it.cloud ? MAP_R + 3 : MAP_R) + 3 });
      }
    });
    const hitsCircle = (r, c) => {
      const nx = Math.max(r.x0, Math.min(c.x, r.x1)), ny = Math.max(r.y0, Math.min(c.y, r.y1));
      return Math.hypot(nx - c.x, ny - c.y) < c.r;
    };
    const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    const placed = [];
    items.forEach(it => {
      if (it.entry.isGate) return;
      const baseAbove = !!it.labelAbove, baseDx = it.labelDx || 0;
      const cands = [[baseAbove, baseDx], [!baseAbove, baseDx], [baseAbove, baseDx + 34], [baseAbove, baseDx - 34],
                     [!baseAbove, baseDx + 34], [!baseAbove, baseDx - 34]];
      let chosen = null;
      for (const [above, dx] of cands) {
        it.labelAbove = above; it.labelDx = dx;
        const L = this.labelLayout(it);
        const r = { x0: it.c.x + dx - L.w / 2, x1: it.c.x + dx + L.w / 2, y0: it.c.y + L.top, y1: it.c.y + L.bottom };
        const bad = circles.some(c => c.it !== it && hitsCircle(r, c)) || boxes.some(b => overlap(r, b)) || placed.some(p => overlap(r, p));
        if (!bad) { chosen = { above, dx, r }; break; }
      }
      if (!chosen) {
        it.labelAbove = baseAbove; it.labelDx = baseDx;
        const L = this.labelLayout(it);
        chosen = { r: { x0: it.c.x + baseDx - L.w / 2, x1: it.c.x + baseDx + L.w / 2, y0: it.c.y + L.top, y1: it.c.y + L.bottom } };
      }
      placed.push(chosen.r);
    });
  }

  taskLabelSvg(item) {
    const L = this.labelLayout(item);
    const rx = Math.min(10.5 + (L.lines.length - 1) * 2.5, 16);
    return `<rect x="${L.dx - L.w / 2}" y="${L.top}" width="${L.w}" height="${L.bottom - L.top}" rx="${rx}" fill="#0d3b66" fill-opacity="0.92" pointer-events="none"/>` +
      L.lines.map((ln, i) => `<text class="map-label ${L.small ? 'small' : ''}" x="${L.dx}" y="${L.first + i * L.lh}" text-anchor="middle">${escHtml(ln)}</text>`).join('');
  }

  // Draw chained tasks close together (a near-overlapping pair makes the peanut). Only the picture changes;
  // grid spots, ordering and dragging still use the real spots. Also decides where each label goes so labels never collide.
  tighten(items) {
    this.forEachRun(items, (run) => {
      const D = run[0].cloud ? MAP_CLOUD_GAP : MAP_CHAIN_GAP;
      const raw = run.map(it => ({ x: it.c.x, y: it.c.y }));
      const mean = (arr, k) => arr.reduce((n, p) => n + p[k], 0) / arr.length;
      const pos = [{ x: 0, y: 0 }];
      for (let k = 1; k < raw.length; k++) {
        const dx = raw[k].x - raw[k - 1].x, dy = raw[k].y - raw[k - 1].y;
        const len = Math.hypot(dx, dy) || 1;
        pos.push({ x: pos[k - 1].x + dx / len * D, y: pos[k - 1].y + dy / len * D });
      }
      const ox = mean(raw, 'x') - mean(pos, 'x'), oy = mean(raw, 'y') - mean(pos, 'y');
      run.forEach((it, k) => { it.c = { x: pos[k].x + ox, y: pos[k].y + oy }; });
    });
    this.labelRuns(items);
  }

  // runs of chained items that are next to each other (consecutive spots)
  forEachRun(items, fn) {
    let i = 0;
    while (i < items.length) {
      let j = i;
      while (j + 1 < items.length && items[j + 1].linkPrev && items[j + 1].idx === items[j].idx + 1) j++;
      if (j > i) fn(items.slice(i, j + 1));
      i = j + 1;
    }
  }

  // label placement for chained items, by where the neighbours are, so labels never collide
  labelRuns(items) {
    this.forEachRun(items, (run) => {
      run.forEach((it, k) => {
        let below = false, above = false, left = false, right = false;
        [run[k - 1], run[k + 1]].forEach(nb => {
          if (!nb) return;
          const nx = nb.c.x - it.c.x, ny = nb.c.y - it.c.y;
          if (ny > Math.abs(nx) * 0.8) below = true;
          else if (ny < -Math.abs(nx) * 0.8) above = true;
          else if (nx > 0) right = true;
          else left = true;
        });
        it.labelAbove = below && !above;
        it.labelDx = (right && !left) ? -30 : (left && !right) ? 30 : 0;
        it.labelMiddle = left && right;
      });
    });
  }

  // The dragged task(s) as drawn: sliding along the path, stuck in place, or torn off and following the finger.
  movingItems(d, unitItems) {
    const raw = (j) => this.spot(d.origBase + j);
    const make = (pos) => unitItems.map((it, j) => ({ ...it, c: pos(j) }));
    if (d.torn) {
      const mv = make(j => ({ x: raw(j).x + d.delta.x, y: raw(j).y + d.delta.y }));
      this.tighten(mv);
      return mv;
    }
    if (d.locked || !d.path || d.s === undefined) {
      const mv = make(j => ({ x: raw(j).x + d.lean.x, y: raw(j).y + d.lean.y }));
      this.tighten(mv);
      return mv;
    }
    // on the track: the grabbed task sits on the path, the rest of its chain follows along the curve
    const n = unitItems.length, g = d.offsetInUnit;
    const gap = unitItems[0].cloud ? MAP_CLOUD_GAP : MAP_CHAIN_GAP;
    const ss = new Array(n);
    ss[g] = d.s;
    for (let j = g + 1; j < n; j++) ss[j] = this.advanceAlong(d.path, ss[j - 1], +1, gap);
    for (let j = g - 1; j >= 0; j--) ss[j] = this.advanceAlong(d.path, ss[j + 1], -1, gap);
    const mv = make(j => {
      const p = this.pointAt(d.path, ss[j]);
      return { x: p.x + d.lean.x, y: p.y + d.lean.y };
    });
    this.labelRuns(mv);
    return mv;
  }

  // Wrought-iron double gate standing on the path (the path colour already shows the stage).
  // Closed: the two leaves meet in the middle. Passed: the leaves stand open against the posts, faded.
  // A dragged floating task never opens it (it lifts over it); a stage-tied task pushed at it makes it
  // rattle (see applyGateFx), which is also why the animated parts carry classes.
  gateSvg(item) {
    const { entry, c } = item;
    const open = entry.state === 'gate';
    const d = this.drag;
    const blocked = !!(d && !d.locked && d.blockedGate === entry.key);
    const tieCol = blocked ? stageColor(d.draggedStage) : null;
    const sx = open ? 0.28 : 1;
    const bars = (x0, mirror) => [0, 1, 2, 3].map(i => {
      const x = mirror ? x0 + 24 - i * 6.6 : x0 + 3 + i * 6.6;
      return `<rect class="iron" x="${x - 1.6}" y="-22" width="3.2" height="44" rx="1.6" fill="${MAP_IRON}"/>
              <path class="iron" d="M${x - 3.4} -21 L${x} -31 L${x + 3.4} -21 Z" fill="${MAP_IRON}"/>`;
    }).join('');
    const rails = (x0) => `<rect class="iron" x="${x0}" y="-14" width="27" height="3.5" rx="1.7" fill="${MAP_IRON}"/><rect class="iron" x="${x0}" y="10" width="27" height="3.5" rx="1.7" fill="${MAP_IRON}"/>`;
    const leaf = (cls, x0, hinge, mirror) => `<g class="${cls}" transform="translate(${hinge * (1 - sx)} 0) scale(${sx} 1)">${rails(x0)}${bars(x0, mirror)}</g>`;
    const lock = blocked
      ? `<g class="gate-lock"><path d="M-6 -3 v-5 a6 6 0 0 1 12 0 v5" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>
           <rect x="-9.5" y="-3.5" width="19" height="15" rx="4" fill="${tieCol}" stroke="#fff" stroke-width="2.5"/></g>` : '';
    const tag = blocked ? this.labelSvg(`Stage ${d.draggedStage} only`, -44, 0, false, tieCol) : this.labelSvg('Stage ' + ((entry.task.stage || 1) + 1), MAP_R + 24);
    return `<g class="map-node map-gate" data-key="${entry.key}" transform="translate(${c.x} ${c.y})" opacity="${open ? 0.5 : 1}">
      <g class="gate-shake">
        <rect class="iron" x="-37" y="-27" width="8" height="56" rx="4" fill="${MAP_IRON}"/>
        <rect class="iron" x="29" y="-27" width="8" height="56" rx="4" fill="${MAP_IRON}"/>
        <circle class="iron" cx="-33" cy="-30" r="5.5" fill="${MAP_IRON}"/>
        <circle class="iron" cx="33" cy="-30" r="5.5" fill="${MAP_IRON}"/>
        ${leaf('leaf-l', -28, -28, false)}${leaf('leaf-r', 1, 28, true)}
        ${lock}
      </g>
      ${tag}
    </g>`;
  }

  // Drives the gate animation while a stage-tied task is pushed against it. Time based, so it survives the
  // map being redrawn on every finger move: leaves push ajar, fall shut with a rattle, tinting toward the
  // task's stage colour, and the padlock pulses.
  applyGateFx() {
    const d = this.drag;
    if (!d || d.blockedGate === null || d.blockedGate === undefined) return;
    const g = this.svg.querySelector(`.map-gate[data-key="${d.blockedGate}"]`);
    if (!g) return;
    const entry = this.m.seq.find(en => en.key === d.blockedGate);
    const tieCol = stageColor(d.draggedStage);
    const T = 1100;
    const p = (((performance.now() - (d.blockT0 || performance.now())) % T) + T) % T / T;
    const openAmt = p < 0.45 ? Math.sin(p / 0.45 * Math.PI) : 0;
    const shaking = p > 0.45 && p < 0.78;
    const rattle = shaking ? Math.sin((p - 0.45) * 95) * 3.2 * (1 - (p - 0.45) / 0.33) : 0;
    const flash = Math.max(openAmt * 0.85, p > 0.45 && p < 0.72 ? 1 - (p - 0.45) / 0.27 : 0);
    const sx = 1 - 0.34 * openAmt;
    const tint = mixHex(MAP_IRON, tieCol, flash);
    g.querySelector('.gate-shake').setAttribute('transform', `translate(${rattle.toFixed(2)} 0)`);
    g.querySelector('.leaf-l').setAttribute('transform', `translate(${(-28 * (1 - sx)).toFixed(3)} 0) scale(${sx.toFixed(3)} 1)`);
    g.querySelector('.leaf-r').setAttribute('transform', `translate(${(28 * (1 - sx)).toFixed(3)} 0) scale(${sx.toFixed(3)} 1)`);
    g.querySelectorAll('.iron').forEach(el => el.setAttribute('fill', tint));
    const lock = g.querySelector('.gate-lock');
    if (lock) {
      const pulse = 1 + 0.22 * Math.max(0, Math.sin(p * Math.PI * 2 - 0.4));
      lock.setAttribute('transform', `translate(0 4) scale(${pulse.toFixed(3)})`);
    }
  }

  startGateFx() {
    if (this.fxRaf) return;
    const step = () => {
      const d = this.drag;
      if (!this.isOpen || !d || d.blockedGate === null || d.blockedGate === undefined) { this.fxRaf = null; return; }
      this.applyGateFx();
      this.fxRaf = requestAnimationFrame(step);
    };
    this.fxRaf = requestAnimationFrame(step);
  }

  contentSvg(item) {
    if (item.entry.isGate) return this.gateSvg(item);
    const { entry, c } = item;
    const t = entry.task;
    const movable = this.m.movable.some(u => u.includes(entry)) || this.isLockedDeletable(entry);
    const name = String(t.name || '');
    const dim = entry.state === 'done' || entry.state === 'skipped';
    let inner;
    if (t.img) {
      inner = item.cloud
        ? `<image href="${escHtml(t.img)}" x="-38" y="-40" width="80" height="80" preserveAspectRatio="xMidYMid slice" clip-path="url(#mapcloud-${this.uid})"/>`
        : `<image href="${escHtml(t.img)}" x="${-MAP_IMG_R}" y="${-MAP_IMG_R}" width="${MAP_IMG_R * 2}" height="${MAP_IMG_R * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#mapclip-${this.uid})"/>`;
    } else {
      inner = `<text class="map-initial" x="${item.cloud ? 2 : 0}" y="${item.cloud ? 8 : 10}" text-anchor="middle">${escHtml(name.charAt(0).toUpperCase())}</text>`;
    }
    let badge = '';
    if (entry.state === 'done') {
      badge = `<g transform="translate(${MAP_R * 0.7} ${-MAP_R * 0.7})"><circle r="12" fill="#4caf50" stroke="#ffffff" stroke-width="2"/><path d="M-6 0 L-2 4 L6 -4" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    } else if (entry.state === 'skipped') {
      badge = `<g transform="translate(${MAP_R * 0.7} ${-MAP_R * 0.7})"><circle r="12" fill="#94a3b8" stroke="#ffffff" stroke-width="2"/><path d="M-6 0 L6 0" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/></g>`;
    }
    const pulse = entry.state === 'current'
      ? `<circle class="map-pulse" r="${MAP_R + 9}" fill="none" stroke="#f5c518" stroke-width="4"/>` : '';
    return `<g class="map-node ${movable && !entry.isGate ? 'movable' : ''}" data-key="${entry.key}" transform="translate(${c.x} ${c.y})">
      <circle r="${MAP_R + 8}" fill="transparent"/>
      ${pulse}
      <g opacity="${dim ? 0.45 : 1}">${inner}${this.taskLabelSvg(item)}</g>
      ${badge}
    </g>`;
  }

  // Shapes of a set of items for one layer. Chained tasks go through a "goo" filter so they merge into a smooth peanut.
  layerSvg(list, byIdx, layer) {
    // a connector belongs to the earlier task of the pair, so it dims together with it
    const draw = (arr) => arr.map(it => {
      if (it.entry.isGate) return '';
      const next = byIdx.get(it.idx + 1);
      const link = next && next.linkPrev && !next.cloud && (layer !== 'border' || next.border) ? this.linkSvg(next, it, layer) : '';
      if (layer === 'border' && !it.border) return link;
      return this.shapeSvg(it, layer) + link;
    }).join('');
    // clouds keep their bumpy outline (overlapping clouds), only circles are smoothed into a peanut
    const crisp = draw(list.filter(it => !it.inChain || it.cloud));
    const chained = draw(list.filter(it => it.inChain && !it.cloud));
    return crisp + (chained ? `<g filter="url(#mapgoo-${this.uid})">${chained}</g>` : '');
  }

  groupSvg(items, withContent) {
    const byIdx = new Map(items.map(i => [i.idx, i]));
    const isDim = (it) => it.entry.state === 'done' || it.entry.state === 'skipped';
    const normal = items.filter(it => !isDim(it));
    const dimmed = items.filter(isDim);
    const shapes = (list) => this.layerSvg(list, byIdx, 'border') + this.layerSvg(list, byIdx, 'fill');
    let out = shapes(normal);
    if (dimmed.length) out += `<g opacity="0.45">${shapes(dimmed)}</g>`;
    if (withContent) out += items.map(it => this.contentSvg(it)).join('');
    return out;
  }

  // One curve piece of the winding path (same curve as before, so pieces join seamlessly).
  segPath(pts, i) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    return `M ${p1.x} ${p1.y} C ${p1.x + (p2.x - p0.x) / 6} ${p1.y + (p2.y - p0.y) / 6}, ${p2.x - (p3.x - p1.x) / 6} ${p2.y - (p3.y - p1.y) / 6}, ${p2.x} ${p2.y}`;
  }

  // Pick the column count (2-6) that lets the whole path show as large as possible in the space available.
  fitLayout() {
    const total = this.m.total;
    // room above the first row for labels that sit above the top half of a vertical chain
    this.pad = this.m.seq.some(e => e.task.chained) ? 18 : MAP_PAD;
    // On a wide screen the bin lives on the right edge (height is the scarce thing there), otherwise at the bottom.
    // Either way that strip is kept free, so the path never runs underneath it.
    this.el.classList.toggle('wide', this.el.clientWidth > this.el.clientHeight * 1.25);
    const cs = getComputedStyle(this.scroll);
    const aw = this.scroll.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = this.scroll.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let best = { cols: 3, scale: 1 };
    if (aw > 0 && ah > 0) {
      best = { cols: 2, scale: 0 };
      // any number of columns that makes sense; prefer fewer (a more winding path) unless more is clearly bigger
      const maxCols = Math.max(2, Math.min(14, total));
      for (let c = 2; c <= maxCols; c++) {
        const rows = Math.max(1, Math.ceil(total / c));
        const sc = Math.min(aw / (c * MAP_CELL_W), ah / (rows * MAP_CELL_H + 10 + this.pad + MAP_LABEL_ROOM));
        if (sc > best.scale * 1.05 + 1e-6) best = { cols: c, scale: sc };
      }
    }
    this.avail = { aw, ah };
    this.cols = best.cols;
    this.scale = Math.min(MAP_MAX_SCALE, Math.max(MAP_MIN_SCALE, best.scale));   // too many tasks: keep readable and scroll
  }

  refresh() {
    const m = this.m;
    const frozen = this.drag && this.drag.view;   // the view must not shift under the finger while dragging
    if (!frozen) this.fitLayout();
    const rows = Math.max(1, Math.ceil(m.total / this.cols));
    const W = this.cols * MAP_CELL_W;

    const list = [...m.fixed, ...this.arrangedUnits().flat()];
    const stagesOn = !!this.inst.routine.stagesEnabled;
    const items = list.map((entry, idx) => ({
      entry, idx, c: this.spot(idx),
      linkPrev: idx > 0 && !!entry.task.chained,
      // thin outline in the stage colour for tasks tied to a stage
      border: (stagesOn && !entry.isGate && entry.task.stage) ? stageColor(entry.task.stage) : null
    }));
    items.forEach((it, i) => {
      it.inChain = it.linkPrev || !!(items[i + 1] && items[i + 1].linkPrev);
      it.cloud = stagesOn && !it.entry.isGate && !it.entry.task.stage;   // floating tasks are clouds, chained or not
    });

    this.tighten(items);
    this.avoidLabelCollisions(items);

    let view = frozen;
    if (!view) {
      let minTop = -MAP_PAD, maxBottom = rows * MAP_CELL_H + 10;
      items.forEach(it => {
        if (it.entry.isGate) { minTop = Math.min(minTop, it.c.y - 62); maxBottom = Math.max(maxBottom, it.c.y + MAP_R + 28); return; }
        const L = this.labelLayout(it);
        minTop = Math.min(minTop, it.c.y - MAP_R - 12, it.c.y + L.top - 2);
        maxBottom = Math.max(maxBottom, it.c.y + L.bottom + 4);
      });
      const y0 = Math.floor(minTop), H = Math.ceil(maxBottom - y0);
      let scale = this.scale;
      if (this.avail && this.avail.aw > 0 && this.avail.ah > 0) scale = Math.min(this.avail.aw / W, this.avail.ah / H);
      scale = Math.min(MAP_MAX_SCALE, Math.max(MAP_MIN_SCALE, scale));
      view = { y0, H, scale };
      this.curView = view;
    }
    this.scale = view.scale;
    this.svg.setAttribute('viewBox', `0 ${view.y0} ${W} ${view.H}`);
    this.svg.style.width = `${W * view.scale}px`;
    this.svg.style.height = `${view.H * view.scale}px`;

    const dragKeys = new Set();
    if (this.drag) {
      if (this.drag.locked) dragKeys.add(this.drag.key);
      else m.movable[this.drag.unitIdx].forEach(en => dragKeys.add(en.key));
    }
    const base = items.filter(it => !dragKeys.has(it.entry.key));
    const unitItems = items.filter(it => dragKeys.has(it.entry.key));

    // Path: one flat colour per stage, brighter where already walked, muted ahead.
    const spots = Array.from({ length: m.total }, (_, k) => this.spot(k));
    const firstOpen = items.findIndex(it => it.entry.state === 'current' || it.entry.state === 'upcoming');
    const curIdx = firstOpen < 0 ? items.length - 1 : firstOpen;
    const gateIdxs = items.filter(it => it.entry.isGate).map(it => it.idx);
    let out = this.defsSvg();
    for (let i = 0; i < spots.length - 1; i++) {
      const zone = 1 + gateIdxs.filter(g => g < i + 1).length;
      const color = stagesOn ? stageColor(zone) : MAP_PATH_NEUTRAL;
      const shown = mixHex(color, MAP_BG, i + 1 <= curIdx ? 0.1 : 0.62);
      out += `<path d="${this.segPath(spots, i)}" fill="none" stroke="${shown}" stroke-width="30" stroke-linecap="round"/>`;
    }
    out += `<g>${this.groupSvg(base, true)}</g>`;

    if (this.drag) {
      // faint ghost where the dragged task would land, real one follows the finger
      out += `<g opacity="0.3">${this.groupSvg(unitItems, false)}</g>`;
      const d = this.drag;
      const moving = this.movingItems(d, unitItems);
      if (d.blockedGate !== null && d.blockedGate !== undefined) moving.forEach(it => { if (it.border) it.borderW = 7; });
      // A dragged floating task rises as it nears a gate and floats over it; its shadow stays on the ground.
      const gates = items.filter(it => it.entry.isGate);
      moving.filter(it => it.cloud).forEach(it => {
        let near = Infinity;
        gates.forEach(g => { if (g.entry.state !== 'gate') near = Math.min(near, Math.hypot(it.c.x - g.c.x, it.c.y - g.c.y)); });
        const k = Math.max(0, Math.min(1, (MAP_HOVER_OUTER - near) / (MAP_HOVER_OUTER - MAP_HOVER_INNER)));
        const lift = k * k * (3 - 2 * k) * MAP_FLOAT_LIFT;
        out += `<g transform="translate(${it.c.x + 4} ${it.c.y + 12}) scale(${(1 - 0.18 * lift / MAP_FLOAT_LIFT).toFixed(3)})" fill="#04182e" opacity="0.28" pointer-events="none">${MAP_CLOUD}</g>`;
        it.c = { x: it.c.x, y: it.c.y - lift };
      });
      out += `<g class="map-dragging">${this.groupSvg(moving, true)}</g>`;
    }
    this.svg.innerHTML = out;
    this.applyGateFx();
  }
}

class RoutineInstance {
  constructor(profile, routineData, panSide) {
    this.profile = profile;
    this.routine = JSON.parse(JSON.stringify(routineData));
    this.panSide = panSide; 
    this.queue = buildQueueWithGates(this.routine);
    this.done = [];       // { task, status: 'done' | 'skipped' | 'gate' }
    this.deleted = [];    // removed from the map: arrays of tasks (a chain is one entry)
    this.mapView = null;
    this.currentTask = null;
    this.elapsed = 0;
    this.isPaused = false;
    this.isOvertime = false;
    this.intervalId = null;
    this.chimeIntervalId = null;
    this.container = document.createElement('div');
    this.container.className = 'partition';
    this.advanceTask();
  }

  advanceTask(status = 'done') {
    this.cleanup();
    if (this.currentTask) this.done.push({ task: this.currentTask, status });
    // gates are passed automatically when the child reaches them
    while (this.queue.length && this.queue[0].gate) this.done.push({ task: this.queue.shift(), status: 'gate' });
    if (this.queue.length === 0) { this.completeRoutine(); return; }
    
    this.currentTask = this.queue.shift();
    this.elapsed = 0;
    this.isOvertime = false;
    this.renderTask();
    this.intervalId = setInterval(() => this.tick(), 1000);
    evaluateGlobalAudio();
  }

  // The map put a different task first: pass any gates now at the front, then start that task from scratch.
  // (this.queue already holds the new order, including the previous current task.)
  switchCurrent() {
    this.cleanup();
    this.isPaused = false;
    while (this.queue.length && this.queue[0].gate) this.done.push({ task: this.queue.shift(), status: 'gate' });
    if (this.queue.length === 0) { this.currentTask = null; this.completeRoutine(); return; }
    this.currentTask = this.queue.shift();
    this.elapsed = 0;
    this.isOvertime = false;
    this.renderTask();
    this.intervalId = setInterval(() => this.tick(), 1000);
    evaluateGlobalAudio();
    saveSessionState();
  }

  tick() {
    if (this.isPaused) return;
    this.elapsed++;
    this.updateUI();
    if (this.currentTask.maxTime > 0 && this.elapsed >= this.currentTask.maxTime && !this.isOvertime) {
      this.isOvertime = true;
      const btnFinish = this.container.querySelector('.btn-finish');
      if (btnFinish) btnFinish.classList.add('overtime');
      
      this.chimeIntervalId = setInterval(() => {
        if (!this.isPaused) playSFX('warning', this.panSide);
      }, 30000);
      if (!this.isPaused) playSFX('warning', this.panSide);
      evaluateGlobalAudio();
    }
    saveSessionState();
  }

  updateUI() {
    const btnFinish = this.container.querySelector('.btn-finish');
    if (this.currentTask.minTime > 0) {
      if (this.elapsed >= this.currentTask.minTime) {
        if(btnFinish) btnFinish.style.visibility = 'visible';
      } else {
        if(btnFinish) btnFinish.style.visibility = 'hidden';
      }
    }
    
    const fill = this.container.querySelector('.timer-fill');
    if (fill && this.currentTask.maxTime > 0) {
      const pct = Math.min((this.elapsed / this.currentTask.maxTime) * 100, 100);
      fill.style.width = `${pct}%`;
      if (pct > 90) fill.style.background = '#ff1744';
    }
  }

 renderTask() {
    if (this.currentTask.img) {
      this.container.style.backgroundImage = 'none';
      const palette = ['#9edbf7', '#8e66bc', '#dd3938', '#fae588', '#1d4177', '#de8a45', '#c3e8b2', '#60bba9'];
      const img = new Image();
      img.src = this.currentTask.img;
      img.onload = () => {
        const cvs = document.createElement('canvas');
        cvs.width = img.width;
        cvs.height = img.height;
        const ctx = cvs.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const [r, g, b] = ctx.getImageData(img.width - 5, 5, 1, 1).data;
        let closest = palette[0], minD = Infinity;
        palette.forEach(hex => {
          const d = Math.pow(r - parseInt(hex.slice(1,3),16), 2) + 
                    Math.pow(g - parseInt(hex.slice(3,5),16), 2) + 
                    Math.pow(b - parseInt(hex.slice(5,7),16), 2);
          if (d < minD) { minD = d; closest = hex; }
        });
        this.container.style.backgroundColor = closest;
        
        requestAnimationFrame(updatePWAThemeColor);
      };
    } else {
      this.container.style.backgroundImage = 'none';
      this.container.style.backgroundColor = 'transparent';

      requestAnimationFrame(updatePWAThemeColor);
    }

    this.container.innerHTML = `
      <div class="partition-top">
        <div class="header-bar">${this.currentTask.name}</div>
        ${this.currentTask.maxTime > 0 ? `<div class="timer-bar"><div class="timer-fill" style="width:0%"></div></div>` : ''}
      </div>
      <div class="partition-body-combined">
        <div class="mute-controls hidden" style="position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 10; display: flex; gap: 10px; pointer-events: auto;">
          <button class="kid-btn btn-mute-music" style="font-size: 14px; padding: 8px 16px; margin: 0; min-width: auto; box-shadow: 0 4px 0 #0a4b80;"></button>
          <button class="kid-btn btn-mute-sounds" style="font-size: 14px; padding: 8px 16px; margin: 0; min-width: auto; box-shadow: 0 4px 0 #0a4b80;"></button>
        </div>
        <button class="kid-btn btn-map">Map</button>
        <div class="partition-middle">
          ${this.currentTask.img ? `<img src="${this.currentTask.img}" class="task-display-image" alt="Task Graphic">` : ''}
        </div>
        <div class="partition-controls">
          <button class="kid-btn btn-finish" ${this.currentTask.minTime > 0 ? 'style="visibility: hidden;"' : ''}>Finish</button>
          <button class="kid-btn btn-pause">Pause</button>
          <div class="kid-name-display">${this.profile.name}</div>
          <button class="kid-btn tilted btn-skip" ${getSkipMode(this.currentTask) === 'none' ? 'disabled' : ''}>Skip</button>
          <button class="kid-btn btn-exit">Exit</button>
        </div>
      </div>
    `;

    this.container.querySelector('.btn-finish').onclick = () => {
      if (this.queue.some(t => !t.gate)) {
        playSFX('complete', this.panSide);
      }
      this.advanceTask();
    };

    const skipBtn = this.container.querySelector('.btn-skip');
    const skipMode = getSkipMode(this.currentTask);
    if (skipBtn && skipMode !== 'none') {
      skipBtn.onclick = () => {
        if (skipMode === 'gated') {
          window.openParentGate(() => this.advanceTask('skipped'));
        } else {
          window.customConfirm(`Skip ${this.currentTask.name}?`, () => this.advanceTask('skipped'));
        }
      };
    }

    this.container.querySelector('.btn-pause').onclick = (e) => {
      this.isPaused = !this.isPaused;
      e.target.textContent = this.isPaused ? 'Resume' : 'Pause';
      this.updateMuteControlsVisibility();
      evaluateGlobalAudio(); 
    };

    this.container.querySelector('.btn-exit').onclick = () => {
      window.customConfirm("Exit Routine?", () => this.destroy());
    };

    this.container.querySelector('.btn-mute-music').onclick = () => {
      toggleMusicMute();
    };

    this.container.querySelector('.btn-mute-sounds').onclick = () => {
      toggleSoundMute();
    };

    this.container.querySelector('.btn-map').onclick = () => {
      if (!this.mapView) this.mapView = new RoutineMap(this);
      this.mapView.open();
    };
    if (this.mapView && this.mapView.isOpen) this.container.appendChild(this.mapView.el);

    this.updateMuteControlsVisibility();
  }

  completeRoutine() {
    playSFX('victory', this.panSide);
    this.container.innerHTML = `<div class="header-bar">Great Job ${this.profile.name}!</div>`;
    setTimeout(() => this.destroy(), 3000);
  }

  cleanup() {
    clearInterval(this.intervalId);
    clearInterval(this.chimeIntervalId);
  }

  destroy() {
    this.cleanup();
    activeInstances = activeInstances.filter(i => i !== this);
    this.container.remove();
    evaluateGlobalAudio();
    saveSessionState();
    if (activeInstances.length === 0) { stopBGM(); renderKidsHub(); }
  }

  updateMuteControlsVisibility() {
    const muteControls = this.container.querySelector('.mute-controls');
    if (muteControls) {
      if (this.isPaused) {
        muteControls.classList.remove('hidden');
        this.updateMuteButtonsText();
      } else {
        muteControls.classList.add('hidden');
      }
    }
  }

    updateMuteButtonsText() {
    const btnMusic = this.container.querySelector('.btn-mute-music');
    const btnSounds = this.container.querySelector('.btn-mute-sounds');
    
    const musicOnSvg = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display: block;"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>`;
    const musicOffSvg = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display: block;"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle><line x1="3" y1="21" x2="21" y2="3" stroke-width="3"></line></svg>`;
    
    const soundsOnSvg = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display: block;"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>`;
    const soundsOffSvg = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display: block;"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path><line x1="3" y1="21" x2="21" y2="3" stroke-width="3"></line></svg>`;

    if (btnMusic) btnMusic.innerHTML = isMusicMuted ? musicOffSvg : musicOnSvg;
    if (btnSounds) btnSounds.innerHTML = isSoundMuted ? soundsOffSvg : soundsOnSvg;
  }
}

function startRoutineExecution() {
  const rData = routines.find(r => r.id === pendingRoutineId);
  const container = document.getElementById('routine-container');
  container.innerHTML = '';
  activeInstances = [];

  selectedKidsForRoutine.forEach((kid, idx) => {
    const panSide = selectedKidsForRoutine.length === 2 ? (idx === 0 ? -0.4 : 0.4) : 0;
    const instance = new RoutineInstance(kid, rData, panSide);
    activeInstances.push(instance);
    container.appendChild(instance.container);
  });
  switchView('activeRoutine');
  if (audioCtx.state === 'suspended') audioCtx.resume();
  playBGM('standard');
  saveSessionState();
}

function evaluateGlobalAudio() {
  if (activeInstances.length === 0) { stopBGM(); return; }
  
  const allPaused = activeInstances.every(i => i.isPaused);
  if (allPaused) {
    if (audioCtx.state === 'running') audioCtx.suspend();
    return;
  } else {
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }

  const anyOvertime = activeInstances.some(i => i.isOvertime);
  playBGM(anyOvertime ? 'urgent' : 'standard');
}

// ==========================================
// 8. Session State Recovery
// ==========================================
async function saveSessionState() {
  if (activeInstances.length === 0) {
    await dbDelete('state', 'current');
    return;
  }
  const stateData = activeInstances.map(i => ({
    profile: i.profile,
    routine: i.routine,
    queue: i.queue,
    done: i.done,
    deleted: i.deleted,
    currentTask: i.currentTask,
    elapsed: i.elapsed,
    panSide: i.panSide,
    isPaused: i.isPaused,
    music: currentMusic
  }));
  await dbPut('state', { id: 'current', instances: stateData });
}

document.getElementById('btn-scrap-session').onclick = async () => {
  await dbDelete('state', 'current');
  document.getElementById('modal-recovery').classList.add('hidden');
  if (profiles.length === 0) switchView('parentDash'); else renderKidsHub();
};

document.getElementById('btn-resume-session').onclick = () => {
  document.getElementById('modal-recovery').classList.add('hidden');
  const container = document.getElementById('routine-container');
  container.innerHTML = '';
  activeInstances = [];
  currentMusic = window.recoveredState[0].music || 'classic';
  
  window.recoveredState.forEach(st => {
    const instance = new RoutineInstance(st.profile, st.routine, st.panSide);
    instance.queue = st.queue;
    instance.done = st.done || [];
    instance.deleted = st.deleted || [];
    instance.currentTask = st.currentTask;
    instance.elapsed = st.elapsed;
    instance.isPaused = st.isPaused || false;
    instance.renderTask();
    activeInstances.push(instance);
    container.appendChild(instance.container);
  });
  switchView('activeRoutine');
  if (audioCtx.state === 'suspended') audioCtx.resume();
  evaluateGlobalAudio();
};

// Start
document.addEventListener('DOMContentLoaded', initApp);
