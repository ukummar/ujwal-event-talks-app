// Global App State
let releaseNotes = [];
let selectedNotes = new Set();
let currentFilter = 'all';
let currentSearch = '';
let currentSort = 'newest';

// DOM Elements
const notesContainer = document.getElementById('notesContainer');
const refreshBtn = document.getElementById('refreshBtn');
const refreshIcon = document.getElementById('refreshIcon');
const btnText = document.getElementById('btnText');
const cacheStatusText = document.getElementById('cacheStatusText');
const indicatorDot = document.querySelector('.indicator-dot');
const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const sortBySelect = document.getElementById('sortBy');
const shareDrawer = document.getElementById('shareDrawer');
const selectedCount = document.getElementById('selectedCount');
const tweetSelectedBtn = document.getElementById('tweetSelectedBtn');
const activeFiltersRow = document.getElementById('activeFiltersRow');
const activeFiltersContainer = document.getElementById('activeFiltersContainer');

// Stats Counters Elements
const countAll = document.getElementById('count-all');
const countFeature = document.getElementById('count-feature');
const countChange = document.getElementById('count-change');
const countIssue = document.getElementById('count-issue');
const countDeprecation = document.getElementById('count-deprecation');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Event Listeners Setup
function setupEventListeners() {
    refreshBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    searchInput.addEventListener('input', (e) => {
        currentSearch = e.target.value.toLowerCase();
        toggleClearSearchButton();
        renderReleaseNotes();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        currentSearch = '';
        toggleClearSearchButton();
        renderReleaseNotes();
    });

    sortBySelect.addEventListener('change', (e) => {
        currentSort = e.target.value;
        renderReleaseNotes();
    });

    tweetSelectedBtn.addEventListener('click', tweetMultiple);
}

function toggleClearSearchButton() {
    if (currentSearch.length > 0) {
        clearSearchBtn.style.display = 'block';
    } else {
        clearSearchBtn.style.display = 'none';
    }
}

// Fetch Release Notes from Flask API
async function fetchReleaseNotes(forceRefresh = false) {
    setLoadingState(true);
    
    let url = '/api/release-notes';
    if (forceRefresh) {
        url += '?force=true';
    }

    try {
        const response = await fetch(url);
        const result = await response.json();

        if (result.success) {
            releaseNotes = result.data;
            updateCacheIndicator(result.source, result.timestamp);
            updateStats();
            renderReleaseNotes();
            
            if (forceRefresh) {
                showToast("Release notes feed refreshed successfully!");
            }
        } else {
            console.error("Failed to load release notes:", result.error);
            showToast("Failed to fetch release notes: " + result.error, true);
            setCacheIndicatorError(result.error);
            renderEmptyState("Error Loading Feed", "We could not fetch the feed. Please try refreshing again.");
        }
    } catch (error) {
        console.error("Error fetching release notes API:", error);
        showToast("Error connecting to server.", true);
        setCacheIndicatorError(error.message);
        renderEmptyState("Server Error", "Could not connect to the backend server. Make sure the server is running.");
    } finally {
        setLoadingState(false);
    }
}

// Set loading UI states (spinning, indicators)
function setLoadingState(isLoading) {
    if (isLoading) {
        refreshIcon.classList.add('spinning');
        refreshBtn.disabled = true;
        btnText.textContent = 'Updating...';
        indicatorDot.classList.add('syncing');
        indicatorDot.classList.remove('error');
        cacheStatusText.textContent = 'Syncing feed...';
        
        // Show Skeleton loaders
        renderSkeletons();
    } else {
        refreshIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
        btnText.textContent = 'Refresh Feed';
        indicatorDot.classList.remove('syncing');
    }
}

// Update Cache state indicator top right
function updateCacheIndicator(source, timestamp) {
    indicatorDot.className = 'indicator-dot'; // Reset classes
    
    const timeStr = new Date(timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    if (source === 'live') {
        cacheStatusText.textContent = `Live Feed (updated at ${timeStr})`;
    } else if (source === 'cache') {
        cacheStatusText.textContent = `Cached (synced at ${timeStr})`;
    } else if (source === 'cache_fallback') {
        indicatorDot.classList.add('error');
        cacheStatusText.textContent = `Fallback Cache (feed request failed)`;
    }
}

function setCacheIndicatorError(msg) {
    indicatorDot.className = 'indicator-dot error';
    cacheStatusText.textContent = `Error: ${msg || 'Connection failed'}`;
}

// Render skeleton loaders
function renderSkeletons() {
    notesContainer.innerHTML = '';
    for (let i = 0; i < 4; i++) {
        const skeleton = document.createElement('div');
        skeleton.className = 'skeleton-card';
        skeleton.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <div style="display:flex; gap:10px;">
                    <div class="skeleton-badge shimmer"></div>
                    <div class="skeleton-date shimmer"></div>
                </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:8px; margin: 15px 0;">
                <div class="skeleton-line shimmer"></div>
                <div class="skeleton-line shimmer"></div>
                <div class="skeleton-line short shimmer"></div>
            </div>
            <div class="skeleton-footer shimmer"></div>
        `;
        notesContainer.appendChild(skeleton);
    }
}

// Compute statistics counters
function updateStats() {
    const counts = { all: 0, feature: 0, change: 0, issue: 0, deprecation: 0, update: 0 };
    
    releaseNotes.forEach(note => {
        counts.all++;
        const typeKey = note.type.toLowerCase();
        if (counts.hasOwnProperty(typeKey)) {
            counts[typeKey]++;
        } else {
            counts.update++; // Group other types into general update count
        }
    });

    countAll.textContent = counts.all;
    countFeature.textContent = counts.feature;
    countChange.textContent = counts.change;
    countIssue.textContent = counts.issue;
    countDeprecation.textContent = counts.deprecation;
}

// Category filter toggle handler
function setCategoryFilter(category) {
    currentFilter = category;
    
    // Update active visual states in sidebar
    const statCards = document.querySelectorAll('.stat-item');
    statCards.forEach(card => card.classList.remove('active'));
    
    const activeCard = document.getElementById(`filter-${category}-card`);
    if (activeCard) {
        activeCard.classList.add('active');
    }
    
    updateActiveFiltersRow();
    renderReleaseNotes();
}

// Dynamic Active Filter Tag Row management
function updateActiveFiltersRow() {
    activeFiltersContainer.innerHTML = '';
    
    let hasFilters = false;
    
    if (currentFilter !== 'all') {
        hasFilters = true;
        const chip = document.createElement('span');
        chip.className = 'filter-chip';
        chip.innerHTML = `
            Category: ${currentFilter}
            <button class="filter-chip-remove" onclick="setCategoryFilter('all')">&times;</button>
        `;
        activeFiltersContainer.appendChild(chip);
    }
    
    if (currentSearch.trim() !== '') {
        hasFilters = true;
        const chip = document.createElement('span');
        chip.className = 'filter-chip';
        chip.innerHTML = `
            Query: "${currentSearch}"
            <button class="filter-chip-remove" onclick="clearSearchFilter()">&times;</button>
        `;
        activeFiltersContainer.appendChild(chip);
    }
    
    activeFiltersRow.style.display = hasFilters ? 'flex' : 'none';
}

function clearSearchFilter() {
    searchInput.value = '';
    currentSearch = '';
    toggleClearSearchButton();
    updateActiveFiltersRow();
    renderReleaseNotes();
}

function clearAllFilters() {
    searchInput.value = '';
    currentSearch = '';
    toggleClearSearchButton();
    currentFilter = 'all';
    
    const statCards = document.querySelectorAll('.stat-item');
    statCards.forEach(card => card.classList.remove('active'));
    document.getElementById('filter-all-card').classList.add('active');
    
    updateActiveFiltersRow();
    renderReleaseNotes();
}

// Render release notes based on current filters, search, and sort options
function renderReleaseNotes() {
    if (releaseNotes.length === 0) {
        return; // Handled by skeletons / empty state during fetching
    }

    // Filter
    let filteredNotes = releaseNotes.filter(note => {
        // Category Filter
        const typeKey = note.type.toLowerCase();
        let matchesCategory = true;
        if (currentFilter !== 'all') {
            if (currentFilter === 'deprecation') {
                matchesCategory = typeKey === 'deprecation';
            } else if (currentFilter === 'feature') {
                matchesCategory = typeKey === 'feature';
            } else if (currentFilter === 'change') {
                matchesCategory = typeKey === 'change';
            } else if (currentFilter === 'issue') {
                matchesCategory = typeKey === 'issue';
            } else {
                matchesCategory = typeKey !== 'feature' && typeKey !== 'change' && typeKey !== 'issue' && typeKey !== 'deprecation';
            }
        }
        
        // Search Filter
        let matchesSearch = true;
        if (currentSearch) {
            matchesSearch = note.date.toLowerCase().includes(currentSearch) || 
                            note.type.toLowerCase().includes(currentSearch) ||
                            note.content_text.toLowerCase().includes(currentSearch);
        }
        
        return matchesCategory && matchesSearch;
    });

    // Sort
    filteredNotes.sort((a, b) => {
        // Parse dates or dates comparison
        const dateA = new Date(a.updated_iso || a.date);
        const dateB = new Date(b.updated_iso || b.date);
        
        if (currentSort === 'newest') {
            return dateB - dateA;
        } else {
            return dateA - dateB;
        }
    });

    // Display
    notesContainer.innerHTML = '';
    
    if (filteredNotes.length === 0) {
        renderEmptyState("No updates found", "Try adjusting your search criteria or category filter.");
        return;
    }

    filteredNotes.forEach(note => {
        const isSelected = selectedNotes.has(note.id);
        const card = document.createElement('article');
        card.className = `note-card ${isSelected ? 'selected' : ''}`;
        card.id = `card-${note.id}`;
        
        // Clean ID for checkbox values
        const htmlId = note.id.replace(/[^\w-]/g, '_');
        
        // Get category matching class suffix
        let badgeClass = 'badge-update';
        const type = note.type.toLowerCase();
        if (type === 'feature') badgeClass = 'badge-feature';
        else if (type === 'issue') badgeClass = 'badge-issue';
        else if (type === 'change') badgeClass = 'badge-change';
        else if (type === 'deprecation') badgeClass = 'badge-deprecation';
        
        card.innerHTML = `
            <div class="card-header">
                <div class="header-left">
                    <div class="card-select-wrapper">
                        <input type="checkbox" id="checkbox-${htmlId}" class="card-checkbox" 
                            ${isSelected ? 'checked' : ''} 
                            onchange="toggleSelection('${note.id}', this.checked)">
                    </div>
                    <span class="badge ${badgeClass}">${note.type}</span>
                    <span class="card-date">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                        </svg>
                        ${note.date}
                    </span>
                </div>
            </div>
            
            <div class="card-body-content">
                ${note.content_html}
            </div>
            
            <div class="card-actions">
                <a href="${note.link}" target="_blank" class="original-link" rel="noopener noreferrer">
                    Original Release Notes
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>
                    </svg>
                </a>
                <button class="btn btn-tweet" onclick="tweetSingle('${note.id}')" title="Tweet this update">
                    <svg class="btn-icon" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                    <span>Share on X</span>
                </button>
            </div>
        `;
        
        notesContainer.appendChild(card);
    });
}

function renderEmptyState(title, desc) {
    notesContainer.innerHTML = `
        <div class="empty-state">
            <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="12" y1="8" x2="12" y2="16"/>
            </svg>
            <h3 class="empty-title">${title}</h3>
            <p class="empty-desc">${desc}</p>
        </div>
    `;
}

// Selection states management
function toggleSelection(id, checked) {
    const card = document.getElementById(`card-${id}`);
    
    if (checked) {
        selectedNotes.add(id);
        if (card) card.classList.add('selected');
    } else {
        selectedNotes.delete(id);
        if (card) card.classList.remove('selected');
    }
    
    // Update multi-selection drawer visibility
    updateShareDrawer();
}

function updateShareDrawer() {
    const count = selectedNotes.size;
    selectedCount.textContent = count;
    
    if (count === 1) {
        document.getElementById('drawerText').textContent = "update selected to share.";
    } else {
        document.getElementById('drawerText').textContent = "updates selected to share.";
    }
    
    if (count > 0) {
        shareDrawer.classList.add('active');
    } else {
        shareDrawer.classList.remove('active');
    }
}

function clearSelection() {
    selectedNotes.clear();
    
    // Reset all checkboxes visually
    const checkboxes = document.querySelectorAll('.card-checkbox');
    checkboxes.forEach(box => box.checked = false);
    
    // Reset card highlight classes
    const cards = document.querySelectorAll('.note-card');
    cards.forEach(card => card.classList.remove('selected'));
    
    updateShareDrawer();
}

// Single Tweet Composer & Launcher
function tweetSingle(id) {
    const note = releaseNotes.find(item => item.id === id);
    if (!note) return;
    
    const tweetText = note.tweet_text;
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    
    window.open(twitterUrl, '_blank', 'noopener,noreferrer,width=550,height=420');
}

// Multiple Digest Tweet Composer & Launcher
function tweetMultiple() {
    if (selectedNotes.size === 0) return;
    
    // Gather all selected notes data
    const selectedData = releaseNotes.filter(note => selectedNotes.has(note.id));
    
    let tweetText = "🚀 Google Cloud #BigQuery Release Updates:\n\n";
    
    // Format digest lines
    const bulletLines = [];
    selectedData.forEach(note => {
        bulletLines.push(`• [${note.type}] ${note.content_text}`);
    });
    
    // Target constraints:
    // Twitter 280 characters limit.
    // Footer contains link, let's say "🔗 Release Notes: URL"
    const footerLink = "\n\n🔗 Details: https://cloud.google.com/bigquery/docs/release-notes";
    const availableSpace = 280 - tweetText.length - footerLink.length - 10;
    
    // Combine lines and truncate intelligently
    let combinedBullets = "";
    for (let i = 0; i < bulletLines.length; i++) {
        let line = bulletLines[i];
        if (line.length > 90) {
            line = line.substring(0, 87) + "...";
        }
        
        // Check if adding this line exceeds remaining room
        if (combinedBullets.length + line.length + 2 > availableSpace) {
            combinedBullets += "• ...and more updates\n";
            break;
        }
        
        combinedBullets += line + "\n";
    }
    
    tweetText += combinedBullets + footerLink;
    
    // Open window
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer,width=550,height=420');
    
    // Clear selection state after sharing
    clearSelection();
    showToast("Digest generated! Opened in a new tab.");
}

// Toast Feedbacks
function showToast(message, isError = false) {
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toastMessage');
    const toastIcon = document.querySelector('.toast-icon');
    
    toastMessage.textContent = message;
    
    if (isError) {
        toast.style.background = 'rgba(244, 63, 94, 0.95)';
        toastIcon.innerHTML = `
            <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
        `;
    } else {
        toast.style.background = 'rgba(16, 185, 129, 0.95)';
        toastIcon.innerHTML = `
            <polyline points="20 6 9 17 4 12"/>
        `;
    }
    
    toast.classList.add('active');
    
    setTimeout(() => {
        toast.classList.remove('active');
    }, 4000);
}
