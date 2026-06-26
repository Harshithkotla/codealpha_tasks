// --- State & Globals ---
let db;
const DB_NAME = 'MusicPlayerDB';
const STORE_NAME = 'playlist';

let playlist = [];
let currentIndex = -1;
let isPlaying = false;
let isShuffle = localStorage.getItem('musicPlayerShuffle') === 'true';
let repeatMode = localStorage.getItem('musicPlayerRepeat') || 'none'; // none, all, one
let audio = new Audio();
audio.volume = localStorage.getItem('musicPlayerVolume') || 0.5;

// --- DOM Elements ---
const dom = {
    addSongsBtn: document.getElementById('add-songs-btn'),
    fileInput: document.getElementById('file-input'),
    searchInput: document.getElementById('search-input'),
    playlistEl: document.getElementById('playlist'),
    emptyMsg: document.getElementById('empty-playlist-msg'),
    
    currentTitle: document.getElementById('current-title'),
    currentArtist: document.getElementById('current-artist'),
    albumArt: document.getElementById('album-art'),
    albumArtImg: null, // dynamically added
    defaultArt: document.getElementById('default-art'),
    
    playPauseBtn: document.getElementById('play-pause-btn'),
    playIcon: document.getElementById('play-icon'),
    prevBtn: document.getElementById('prev-btn'),
    nextBtn: document.getElementById('next-btn'),
    shuffleBtn: document.getElementById('shuffle-btn'),
    repeatBtn: document.getElementById('repeat-btn'),
    repeatIcon: document.getElementById('repeat-icon'),
    muteBtn: document.getElementById('mute-btn'),
    volIcon: document.getElementById('vol-icon'),
    
    currentTimeEl: document.getElementById('current-time'),
    totalTimeEl: document.getElementById('total-time'),
    progressWrapper: document.getElementById('progress-wrapper'),
    progressBar: document.getElementById('progress-bar'),
    progressThumb: document.querySelector('.progress-thumb'),
    
    volWrapper: document.getElementById('vol-wrapper'),
    volSlider: document.getElementById('vol-slider'),
    volThumb: document.querySelector('.vol-thumb'),
    
    dragOverlay: document.getElementById('drag-overlay')
};

// SVG Icons Constants
const ICONS = {
    play: '<path d="M8 5v14l11-7z"></path>',
    pause: '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"></path>',
    volHigh: '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"></path>',
    volMute: '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"></path>',
    repeat: '<path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"></path>',
    repeatOne: '<path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2.5V15h-3v.5h1.5v1.5H13v.5h-1.5V18h3v1.5h-4.5v-3h3v-1.5h-3v-1.5h4.5z"></path>' // Approximate repeat one
};

// --- Initialization ---
async function init() {
    await initDB();
    await loadPlaylistFromDB();
    applyInitialState();
    setupEventListeners();
    updateVolumeUI();
}

// --- IndexedDB Setup ---
function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = (e) => {
            db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            }
        };
        request.onsuccess = (e) => {
            db = e.target.result;
            resolve();
        };
        request.onerror = (e) => reject(e.target.error);
    });
}

function loadPlaylistFromDB() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();
        request.onsuccess = () => {
            playlist = request.result || [];
            renderPlaylist();
            resolve();
        };
        request.onerror = (e) => reject(e.target.error);
    });
}

function saveSongToDB(song) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.put(song);
        request.onsuccess = () => resolve();
        request.onerror = (e) => reject(e.target.error);
    });
}

function deleteSongFromDB(id) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = (e) => reject(e.target.error);
    });
}

// --- UI Binding ---
function renderPlaylist(filter = '') {
    dom.playlistEl.innerHTML = '';
    const filtered = playlist.filter(song => song.name.toLowerCase().includes(filter.toLowerCase()));
    
    if (filtered.length === 0) {
        dom.emptyMsg.classList.remove('hidden');
    } else {
        dom.emptyMsg.classList.add('hidden');
    }

    filtered.forEach(song => {
        const li = document.createElement('li');
        li.className = `playlist-item ${currentIndex !== -1 && playlist[currentIndex].id === song.id ? 'active' : ''}`;
        li.dataset.id = song.id;
        
        li.innerHTML = `
            <div class="song-icon">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
                    <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"></path>
                </svg>
            </div>
            <div class="song-details">
                <span class="song-name" title="${escapeHTML(song.name)}">${escapeHTML(song.name)}</span>
            </div>
            <button class="remove-btn" title="Remove" onclick="event.stopPropagation(); removeSong('${song.id}')">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"></path></svg>
            </button>
        `;
        
        li.addEventListener('click', () => {
            const index = playlist.findIndex(s => s.id === song.id);
            if (index !== -1) playSong(index);
        });
        
        dom.playlistEl.appendChild(li);
    });
}

function updateActivePlaylistItem() {
    document.querySelectorAll('.playlist-item').forEach(item => {
        item.classList.remove('active');
        if (currentIndex !== -1 && item.dataset.id === playlist[currentIndex].id) {
            item.classList.add('active');
            item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    });
}

function updateUI() {
    if (currentIndex === -1 || !playlist[currentIndex]) {
        dom.currentTitle.textContent = 'Select a song to play';
        dom.currentArtist.textContent = 'Unknown Artist';
        clearAlbumArt();
        dom.albumArt.classList.remove('spin', 'spin-paused');
        dom.currentTimeEl.textContent = '0:00';
        dom.totalTimeEl.textContent = '0:00';
        dom.progressWrapper.style.setProperty('--progress', '0%');
        return;
    }
    
    const song = playlist[currentIndex];
    const nameWithoutExt = song.name.replace(/\.[^/.]+$/, "");
    
    // Split on " - " if exists, else use entire name as title
    const parts = nameWithoutExt.split(' - ');
    if (parts.length > 1) {
        dom.currentTitle.textContent = parts[0].trim();
        dom.currentArtist.textContent = parts.slice(1).join(' - ').trim();
    } else {
        dom.currentTitle.textContent = nameWithoutExt;
        dom.currentArtist.textContent = 'Unknown Artist';
    }

    if (isPlaying) {
        dom.playIcon.innerHTML = ICONS.pause;
        dom.albumArt.classList.add('spin');
        dom.albumArt.classList.remove('spin-paused');
    } else {
        dom.playIcon.innerHTML = ICONS.play;
        if (dom.albumArt.classList.contains('spin')) {
            dom.albumArt.classList.add('spin-paused');
        }
    }
}

// --- Player Logic ---
async function playSong(index) {
    if (playlist.length === 0 || index < 0 || index >= playlist.length) return;
    
    if (currentIndex !== index) {
        currentIndex = index;
        const song = playlist[currentIndex];
        const url = URL.createObjectURL(song.file);
        audio.src = url;
        
        // Extract album art async
        extractAlbumArt(song.file).then(base64Image => {
            if (base64Image) {
                setAlbumArt(base64Image);
            } else {
                clearAlbumArt();
            }
        });
    }
    
    try {
        await audio.play();
        isPlaying = true;
        localStorage.setItem('musicPlayerLastId', playlist[currentIndex].id);
        updateUI();
        updateActivePlaylistItem();
    } catch (err) {
        console.error('Error playing audio:', err);
        // Might happen if browser blocks autoplay
        isPlaying = false;
        updateUI();
    }
}

function pauseSong() {
    audio.pause();
    isPlaying = false;
    updateUI();
}

function togglePlay() {
    if (currentIndex === -1 && playlist.length > 0) {
        playSong(0);
    } else if (isPlaying) {
        pauseSong();
    } else {
        playSong(currentIndex);
    }
}

function playNext(auto = false) {
    if (playlist.length === 0) return;
    
    if (repeatMode === 'one' && auto) {
        audio.currentTime = 0;
        playSong(currentIndex);
        return;
    }
    
    let nextIndex = currentIndex + 1;
    
    if (isShuffle) {
        let randIndex = Math.floor(Math.random() * playlist.length);
        while (playlist.length > 1 && randIndex === currentIndex) {
            randIndex = Math.floor(Math.random() * playlist.length);
        }
        nextIndex = randIndex;
    } else if (nextIndex >= playlist.length) {
        if (repeatMode === 'all') {
            nextIndex = 0;
        } else if (auto) {
            pauseSong();
            audio.currentTime = 0;
            updateUI();
            return;
        } else {
            nextIndex = 0;
        }
    }
    
    playSong(nextIndex);
}

function playPrev() {
    if (playlist.length === 0) return;
    
    if (audio.currentTime > 3) {
        // If played more than 3 seconds, restart current song
        audio.currentTime = 0;
        return;
    }
    
    let prevIndex = currentIndex - 1;
    if (prevIndex < 0) {
        prevIndex = playlist.length - 1;
    }
    playSong(prevIndex);
}

async function removeSong(id) {
    const index = playlist.findIndex(s => s.id === id);
    if (index === -1) return;
    
    await deleteSongFromDB(id);
    playlist.splice(index, 1);
    
    if (currentIndex === index) {
        pauseSong();
        currentIndex = -1;
        updateUI();
    } else if (currentIndex > index) {
        currentIndex--;
    }
    
    renderPlaylist(dom.searchInput.value);
    updateActivePlaylistItem();
}

function updateVolumeUI() {
    const vol = audio.volume;
    dom.volWrapper.style.setProperty('--volume', `${vol * 100}%`);
    
    if (audio.muted || vol === 0) {
        dom.volIcon.innerHTML = ICONS.volMute;
    } else {
        dom.volIcon.innerHTML = ICONS.volHigh;
    }
}

// --- File Handling & Drag Drop ---
async function handleFiles(files) {
    let added = 0;
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith('audio/')) continue;
        
        const songObj = {
            id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
            name: file.name,
            file: file
        };
        
        await saveSongToDB(songObj);
        playlist.push(songObj);
        added++;
    }
    
    if (added > 0) {
        renderPlaylist(dom.searchInput.value);
        if (currentIndex === -1) {
            updateUI(); // Reset UI
        }
    }
}

// --- ID3 Parser (Lightweight) ---
function extractAlbumArt(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = function(e) {
            const buffer = e.target.result;
            const uint8Array = new Uint8Array(buffer);
            
            if (uint8Array.length < 10 || uint8Array[0] !== 0x49 || uint8Array[1] !== 0x44 || uint8Array[2] !== 0x33) {
                return resolve(null);
            }
            
            const version = uint8Array[3];
            const tagSize = (uint8Array[6] << 21) | (uint8Array[7] << 14) | (uint8Array[8] << 7) | uint8Array[9];
            
            let offset = 10;
            const limit = Math.min(tagSize + 10, uint8Array.length);
            
            while (offset < limit) {
                if (offset + 10 > limit) break;
                
                const frameId = String.fromCharCode(uint8Array[offset], uint8Array[offset+1], uint8Array[offset+2], uint8Array[offset+3]);
                let frameSize = 0;
                
                if (version === 3) {
                    frameSize = (uint8Array[offset+4] << 24) | (uint8Array[offset+5] << 16) | (uint8Array[offset+6] << 8) | uint8Array[offset+7];
                } else if (version === 4) {
                    frameSize = (uint8Array[offset+4] << 21) | (uint8Array[offset+5] << 14) | (uint8Array[offset+6] << 7) | uint8Array[offset+7];
                } else {
                    break;
                }
                
                if (frameSize <= 0) break;
                
                if (frameId === 'APIC' || frameId === 'PIC') {
                    try {
                        let imgOffset = offset + 10;
                        const encoding = uint8Array[imgOffset++];
                        
                        let mimeType = '';
                        while (uint8Array[imgOffset] !== 0 && imgOffset < limit) {
                            mimeType += String.fromCharCode(uint8Array[imgOffset++]);
                        }
                        imgOffset++; 
                        imgOffset++; // pic type
                        
                        if (encoding === 1 || encoding === 2) {
                            while (imgOffset < limit - 1 && (uint8Array[imgOffset] !== 0 || uint8Array[imgOffset+1] !== 0)) imgOffset++;
                            imgOffset += 2;
                        } else {
                            while (uint8Array[imgOffset] !== 0 && imgOffset < limit) imgOffset++;
                            imgOffset++;
                        }
                        
                        const imgData = uint8Array.slice(imgOffset, offset + 10 + frameSize);
                        let binary = '';
                        // Process in chunks to avoid max call stack size exceeded
                        const chunkSize = 8192;
                        for (let i = 0; i < imgData.length; i += chunkSize) {
                            binary += String.fromCharCode.apply(null, imgData.subarray(i, i + chunkSize));
                        }
                        return resolve(`data:${mimeType || 'image/jpeg'};base64,${window.btoa(binary)}`);
                    } catch (e) {
                        console.warn("Failed to parse APIC frame", e);
                    }
                }
                
                offset += 10 + frameSize;
            }
            resolve(null);
        };
        // Read first 5MB
        reader.readAsArrayBuffer(file.slice(0, 5 * 1024 * 1024));
    });
}

function setAlbumArt(src) {
    if (!dom.albumArtImg) {
        dom.albumArtImg = document.createElement('img');
        dom.albumArt.appendChild(dom.albumArtImg);
    }
    dom.albumArtImg.src = src;
    dom.albumArtImg.style.display = 'block';
    dom.defaultArt.style.display = 'none';
}

function clearAlbumArt() {
    if (dom.albumArtImg) {
        dom.albumArtImg.style.display = 'none';
        dom.albumArtImg.src = '';
    }
    dom.defaultArt.style.display = 'block';
}

// --- Utils ---
function formatTime(seconds) {
    if (isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag])
    );
}

// --- Event Listeners ---
function setupEventListeners() {
    // Playback Controls
    dom.playPauseBtn.addEventListener('click', togglePlay);
    dom.nextBtn.addEventListener('click', () => playNext(false));
    dom.prevBtn.addEventListener('click', playPrev);
    
    dom.shuffleBtn.addEventListener('click', () => {
        isShuffle = !isShuffle;
        localStorage.setItem('musicPlayerShuffle', isShuffle);
        dom.shuffleBtn.classList.toggle('active-state', isShuffle);
    });
    
    dom.repeatBtn.addEventListener('click', () => {
        if (repeatMode === 'none') {
            repeatMode = 'all';
            dom.repeatIcon.innerHTML = ICONS.repeat;
            dom.repeatBtn.classList.add('active-state');
        } else if (repeatMode === 'all') {
            repeatMode = 'one';
            dom.repeatIcon.innerHTML = ICONS.repeatOne;
            dom.repeatBtn.classList.add('active-state');
        } else {
            repeatMode = 'none';
            dom.repeatIcon.innerHTML = ICONS.repeat;
            dom.repeatBtn.classList.remove('active-state');
        }
        localStorage.setItem('musicPlayerRepeat', repeatMode);
    });
    
    // Audio Events
    audio.addEventListener('timeupdate', () => {
        dom.currentTimeEl.textContent = formatTime(audio.currentTime);
        if (audio.duration) {
            const percent = (audio.currentTime / audio.duration) * 100;
            dom.progressWrapper.style.setProperty('--progress', `${percent}%`);
        }
    });
    
    audio.addEventListener('loadedmetadata', () => {
        dom.totalTimeEl.textContent = formatTime(audio.duration);
    });
    
    audio.addEventListener('ended', () => playNext(true));
    
    // Seek
    dom.progressWrapper.addEventListener('click', (e) => {
        if (!audio.duration) return;
        const rect = dom.progressWrapper.getBoundingClientRect();
        const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        audio.currentTime = percent * audio.duration;
    });
    
    // Volume
    dom.muteBtn.addEventListener('click', () => {
        audio.muted = !audio.muted;
        updateVolumeUI();
    });
    
    dom.volWrapper.addEventListener('click', (e) => {
        const rect = dom.volWrapper.getBoundingClientRect();
        const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        audio.volume = percent;
        audio.muted = false;
        localStorage.setItem('musicPlayerVolume', percent);
        updateVolumeUI();
    });
    
    // Add logic to make volume draggable could be added, click is good enough for now
    
    // File Input
    dom.addSongsBtn.addEventListener('click', () => dom.fileInput.click());
    dom.fileInput.addEventListener('change', (e) => {
        handleFiles(e.target.files);
        e.target.value = ''; // Reset
    });
    
    // Search
    dom.searchInput.addEventListener('input', (e) => {
        renderPlaylist(e.target.value);
    });
    
    // Drag & Drop
    window.addEventListener('dragover', (e) => {
        e.preventDefault();
        dom.dragOverlay.classList.remove('hidden');
    });
    
    dom.dragOverlay.addEventListener('dragleave', (e) => {
        e.preventDefault();
        dom.dragOverlay.classList.add('hidden');
    });
    
    dom.dragOverlay.addEventListener('drop', (e) => {
        e.preventDefault();
        dom.dragOverlay.classList.add('hidden');
        if (e.dataTransfer.files) {
            handleFiles(e.dataTransfer.files);
        }
    });
    
    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT') return;
        
        switch(e.code) {
            case 'Space':
                e.preventDefault();
                togglePlay();
                break;
            case 'ArrowLeft':
                e.preventDefault();
                playPrev();
                break;
            case 'ArrowRight':
                e.preventDefault();
                playNext(false);
                break;
            case 'ArrowUp':
                e.preventDefault();
                audio.volume = Math.min(1, audio.volume + 0.1);
                localStorage.setItem('musicPlayerVolume', audio.volume);
                updateVolumeUI();
                break;
            case 'ArrowDown':
                e.preventDefault();
                audio.volume = Math.max(0, audio.volume - 0.1);
                localStorage.setItem('musicPlayerVolume', audio.volume);
                updateVolumeUI();
                break;
        }
    });
}

function applyInitialState() {
    if (isShuffle) dom.shuffleBtn.classList.add('active-state');
    if (repeatMode === 'all') {
        dom.repeatIcon.innerHTML = ICONS.repeat;
        dom.repeatBtn.classList.add('active-state');
    } else if (repeatMode === 'one') {
        dom.repeatIcon.innerHTML = ICONS.repeatOne;
        dom.repeatBtn.classList.add('active-state');
    }
    
    const lastId = localStorage.getItem('musicPlayerLastId');
    if (lastId && playlist.length > 0) {
        currentIndex = playlist.findIndex(s => s.id === lastId);
        if (currentIndex === -1) currentIndex = 0;
        
        // Just load the UI, don't auto play
        const song = playlist[currentIndex];
        const url = URL.createObjectURL(song.file);
        audio.src = url;
        
        extractAlbumArt(song.file).then(base64Image => {
            if (base64Image) setAlbumArt(base64Image);
            else clearAlbumArt();
        });
        
        updateUI();
        updateActivePlaylistItem();
    }
}

// Start
init();
