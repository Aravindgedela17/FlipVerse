/* ==========================================================================
   FolioPress — Main Studio Application Controller
   Zero-dependency ES module wiring pdf.js, FlipbookEngine, themes,
   IndexedDB local projects, URL configs, and standalone HTML/PDF export.
   ========================================================================== */

import {
  DESK_THEMES,
  GRADIENT_PRESETS,
  ACCENT_PRESETS,
  ANIMATION_MODES,
  DEFAULT_SETTINGS,
  applySettingsToDOM,
  decodeShareConfig,
} from './themes.js';
import { SAMPLE_CATALOG, buildSampleBook } from './sample-books.js';
import { loadPdfDocument, rotatePageDataUrl } from './pdf-loader.js';
import { FlipbookEngine } from './flipbook-engine.js';
import {
  saveRecentProject,
  listRecentProjects,
  loadRecentProject,
  deleteRecentProject,
  saveStudioPrefs,
  loadStudioPrefs,
} from './storage.js';
import {
  buildShareUrl,
  buildEmbedSnippet,
  downloadOriginalPdf,
  downloadPagesAsPdf,
  downloadStandaloneHtml,
  printPublication,
  downloadPresetJson,
} from './export-utils.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* State */
const state = {
  settings: { ...DEFAULT_SETTINGS },
  book: {
    id: 'form-light',
    sourceType: 'sample', // 'sample' | 'pdf-file' | 'pdf-url'
    sampleId: 'form-light',
    pdfUrl: null,
    title: DEFAULT_SETTINGS.title,
    pages: [],
    aspectRatio: 0.75,
    rawBuffer: null,
    hasRotations: false,
  },
  toastTimer: null,
};

let engine = null;

/* ==========================================================================
   UI Feedback Helpers
   ========================================================================== */
function showToast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
}

function setLoading(visible, percent = 0, label = 'Preparing publication...') {
  const el = $('#stageLoader');
  el.classList.toggle('is-visible', visible);
  $('#loaderFill').style.width = `${Math.max(4, Math.min(100, percent))}%`;
  $('#loaderLabel').textContent = label;
}

function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('is-open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('is-open');
}

async function copyText(text, successMsg = 'Copied to clipboard') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(successMsg);
  }
}

/* ==========================================================================
   Render Dynamic Studio Controls
   ========================================================================== */
function renderStaticPickers() {
  // Animation mode cards
  const animList = $('#animationList');
  animList.innerHTML = ANIMATION_MODES.map(
    (m) => `
      <button class="anim-option" data-anim="${m.id}" type="button">
        <div>
          <div class="anim-option-title">${m.title}</div>
          <div class="anim-option-desc">${m.desc}</div>
        </div>
        <span class="anim-dot"></span>
      </button>
    `
  ).join('');

  // Theme swatches
  const themeGrid = $('#themeGrid');
  themeGrid.innerHTML = DESK_THEMES.map(
    (t) => `
      <button class="theme-card" data-theme-id="${t.id}" type="button">
        <div class="theme-preview" style="background:${t.gradient};">
          <div class="theme-preview-book"></div>
        </div>
        <span class="theme-card-name">${t.name}</span>
      </button>
    `
  ).join('');

  // Gradient dropdown
  $('#gradientSelect').innerHTML = GRADIENT_PRESETS.map(
    (g) => `<option value="${g.css}">${g.name}</option>`
  ).join('');

  // Accent swatches + native color input
  $('#accentSwatches').innerHTML =
    ACCENT_PRESETS.map(
      (a) =>
        `<button class="color-swatch" data-accent="${a.hex}" title="${a.name}" aria-label="${a.name}" style="background:${a.hex};" type="button"></button>`
    ).join('') +
    `<input type="color" id="accentPickerNative" class="color-input-native" value="${state.settings.accent}" title="Custom accent color" />`;

  // Sample publications
  renderSampleGrid();
}

function renderSampleGrid() {
  const grid = $('#sampleGrid');
  grid.innerHTML = SAMPLE_CATALOG.map(
    (s) => `
      <button class="sample-card ${state.book.sourceType === 'sample' && state.book.sampleId === s.id ? 'is-active' : ''}" data-sample-id="${s.id}" type="button">
        <div class="sample-cover">
          <img src="${s.coverPreview}" alt="${s.title}" />
        </div>
        <div class="sample-meta">
          <div class="sample-meta-title">${s.title}</div>
          <div class="sample-meta-sub">${s.subtitle}</div>
        </div>
      </button>
    `
  ).join('');
}

async function refreshRecentProjects() {
  const list = await listRecentProjects();
  const sec = $('#recentSection');
  const container = $('#recentList');
  if (!list.length) {
    sec.hidden = true;
    return;
  }
  sec.hidden = false;
  container.innerHTML = list
    .map((p) => {
      const dateStr = new Date(p.updatedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });
      return `
        <div class="recent-item">
          <div class="recent-item-info">
            <div class="recent-item-title">${p.title}</div>
            <div class="recent-item-sub">${p.pageCount} pages &middot; Saved ${dateStr}</div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button class="btn btn-outline btn-sm" data-open-recent="${p.id}" type="button">Open</button>
            <button class="icon-btn" data-delete-recent="${p.id}" title="Delete from device" aria-label="Delete">&times;</button>
          </div>
        </div>
      `;
    })
    .join('');
}

function syncControlsFromSettings() {
  const s = state.settings;
  applySettingsToDOM(s);

  // Header & metadata
  $('#docTitleInput').value = s.title;
  document.title = `${s.title} — FolioPress`;
  $('#brandTextInput').value = s.brandText || '';

  // Custom brand badge
  const badge = $('#customBrandBadge');
  const badgeImg = $('#customBrandImg');
  const badgeLbl = $('#customBrandLabel');
  if (s.brandText || s.brandLogoDataUrl) {
    badge.classList.add('is-visible');
    badgeLbl.textContent = s.brandText || '';
    if (s.brandLogoDataUrl) {
      badgeImg.src = s.brandLogoDataUrl;
      badgeImg.hidden = false;
    } else {
      badgeImg.hidden = true;
    }
  } else {
    badge.classList.remove('is-visible');
  }

  // Minimal UI preview
  $('#appShell').classList.toggle('is-minimal-ui', Boolean(s.minimalControls));
  $('#toggleMinimalPreview').checked = Boolean(s.minimalControls);

  // Motion tab
  $$('[data-anim]').forEach((btn) =>
    btn.classList.toggle('is-active', btn.dataset.anim === s.animation)
  );
  $('#flipSpeedRange').value = s.flipDuration;
  $('#flipSpeedVal').textContent = `${(s.flipDuration / 1000).toFixed(2)}s`;
  $('#autoFlipRange').value = s.autoFlipInterval;
  $('#autoFlipVal').textContent = `${s.autoFlipInterval}s`;
  $('#toggleHardcover').checked = Boolean(s.hardcover);
  $('#toggleSound').checked = Boolean(s.soundEnabled);
  updateSoundButtonIcon();

  // Layout tab
  $$('[data-spread]').forEach((btn) =>
    btn.classList.toggle('is-active', btn.dataset.spread === s.spreadMode)
  );
  $$('[data-rtl]').forEach((btn) =>
    btn.classList.toggle('is-active', (btn.dataset.rtl === 'true') === Boolean(s.rtl))
  );
  $('#toggleSoloCover').checked = Boolean(s.soloCover);
  $('#toggleThickness').checked = Boolean(s.showThickness);
  $('#toggleSpine').checked = Boolean(s.showSpine);
  $('#togglePaperTexture').checked = Boolean(s.showPaperTexture);
  $('#shadowRange').value = s.shadowIntensity;
  $('#shadowVal').textContent = `${Math.round(s.shadowIntensity * 100)}%`;
  $('#spineRange').value = s.spineDepth;
  $('#spineVal').textContent = `${Math.round(s.spineDepth * 100)}%`;
  $('#radiusRange').value = s.pageRadius;
  $('#radiusVal').textContent = `${s.pageRadius}px`;

  // Theme tab
  $$('[data-theme-id]').forEach((btn) =>
    btn.classList.toggle('is-active', btn.dataset.themeId === s.themeId && !s.customBgColor && !s.customGradient && !s.customBgImage)
  );
  $('#gradientSelect').value = s.customGradient || '';
  if (s.customBgColor) $('#customBgPicker').value = s.customBgColor;
  $$('[data-accent]').forEach((btn) =>
    btn.classList.toggle('is-active', btn.dataset.accent.toLowerCase() === (s.accent || '').toLowerCase())
  );
  const nativeAccent = $('#accentPickerNative');
  if (nativeAccent) nativeAccent.value = s.accent || '#B84A32';
  $$('[data-chrome]').forEach((btn) =>
    btn.classList.toggle('is-active', btn.dataset.chrome === s.chromeMode)
  );

  // Push options to engine
  if (engine) {
    engine.setOptions({
      animation: s.animation,
      flipDuration: s.flipDuration,
      hardcover: s.hardcover,
      spreadMode: s.spreadMode,
      rtl: s.rtl,
      soloCover: s.soloCover,
      showThickness: s.showThickness,
      showSpine: s.showSpine,
      soundEnabled: s.soundEnabled,
    });
  }

  saveStudioPrefs(s);
}

function updateSettings(partial) {
  Object.assign(state.settings, partial);
  syncControlsFromSettings();
  if ($('#publishModal').classList.contains('is-open')) {
    refreshPublishOutputs();
  }
}

function updateSoundButtonIcon() {
  const btn = $('#btnSoundToggle');
  const on = Boolean(state.settings.soundEnabled);
  btn.classList.toggle('is-active', on);
  btn.innerHTML = on
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
}

/* ==========================================================================
   Thumbnail Ribbon & Page Overview Grid
   ========================================================================== */
function renderThumbnails(activePage = 1) {
  const pages = state.book.pages;
  const ribbon = $('#thumbRibbon');
  ribbon.innerHTML = pages
    .map(
      (p) => `
      <button class="thumb-chip ${p.number === activePage ? 'is-active' : ''}" data-goto-page="${p.number}" title="Go to page ${p.number}" type="button">
        <img src="${p.thumbSrc || p.src}" alt="Page ${p.number}" loading="lazy" />
        <span>${p.number}</span>
      </button>
    `
    )
    .join('');

  const overview = $('#overviewGrid');
  overview.innerHTML = pages
    .map(
      (p) => `
      <div class="overview-item ${p.number === activePage ? 'is-active' : ''}" data-overview-page="${p.number}">
        <div class="overview-thumb">
          <img src="${p.thumbSrc || p.src}" alt="Page ${p.number}" loading="lazy" />
        </div>
        <div class="overview-caption">
          <span>Page ${p.number}</span>
          <button type="button" data-rotate-page="${p.index}" title="Rotate 90° clockwise">Rotate &#8635;</button>
        </div>
      </div>
    `
    )
    .join('');
}

function updateActiveThumb(pageNum) {
  $$('.thumb-chip').forEach((c) =>
    c.classList.toggle('is-active', Number(c.dataset.gotoPage) === pageNum)
  );
  $$('.overview-item').forEach((c) =>
    c.classList.toggle('is-active', Number(c.dataset.overviewPage) === pageNum)
  );
}

/* ==========================================================================
   Book Loading Flows (Sample / File / URL / Recent IndexedDB)
   ========================================================================== */
function mountBook(bookObj, { sourceType, sampleId = null, pdfUrl = null, startPage = 1 } = {}) {
  state.book = {
    id: bookObj.id || `${sourceType}-${Date.now()}`,
    sourceType,
    sampleId,
    pdfUrl,
    title: bookObj.title || 'Untitled Publication',
    pages: bookObj.pages,
    aspectRatio: bookObj.aspectRatio || 0.75,
    rawBuffer: bookObj.rawBuffer || null,
    hasRotations: false,
  };

  state.settings.title = state.book.title;
  $('#pageScrubber').max = String(bookObj.pages.length);
  $('#pageTotalLabel').textContent = String(bookObj.pages.length);
  $('#shareStartPage').max = String(bookObj.pages.length);
  $('#shareStartPage').value = String(startPage);

  renderSampleGrid();
  renderThumbnails(startPage);
  syncControlsFromSettings();
  engine.loadPages(bookObj.pages, bookObj.aspectRatio, startPage);
}

async function openSample(sampleId, startPage = 1) {
  setLoading(true, 35, 'Typesetting sample publication...');
  try {
    const book = await buildSampleBook(sampleId);
    mountBook(book, { sourceType: 'sample', sampleId, startPage });
    setLoading(false, 100, 'Ready');
  } catch (err) {
    setLoading(false);
    showToast(`Could not load sample: ${err.message}`);
  }
}

async function openPdfFile(file, startPage = 1) {
  if (!file) return;
  if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    showToast('Please select a valid PDF document (.pdf).');
    return;
  }
  closeModal('libraryModal');
  setLoading(true, 10, 'Reading PDF...');
  try {
    const result = await loadPdfDocument(file, {
      onProgress: ({ current, total, label }) => {
        setLoading(true, Math.round((current / Math.max(1, total)) * 92) + 6, label);
      },
    });
    mountBook(result, { sourceType: 'pdf-file', startPage });
    // Persist locally in IndexedDB for instant reopen later
    const savedId = await saveRecentProject({
      title: result.title,
      pageCount: result.pageCount,
      thumbSrc: result.pages[0]?.thumbSrc,
      settings: state.settings,
      pdfBuffer: result.rawBuffer,
    });
    if (savedId) state.book.id = savedId;
    setLoading(false);
    showToast(`Opened "${result.title}" (${result.pageCount} pages)`);
    refreshRecentProjects();
  } catch (err) {
    setLoading(false);
    showToast(`Failed to open PDF: ${err.message}`);
  }
}

async function openPdfFromUrl(url, startPage = 1) {
  const clean = (url || '').trim();
  if (!clean) {
    showToast('Enter a valid PDF URL first.');
    return;
  }
  closeModal('libraryModal');
  setLoading(true, 12, 'Fetching remote PDF...');
  try {
    const result = await loadPdfDocument(clean, {
      onProgress: ({ current, total, label }) => {
        setLoading(true, Math.round((current / Math.max(1, total)) * 90) + 8, label);
      },
    });
    mountBook(result, { sourceType: 'pdf-url', pdfUrl: clean, startPage });
    setLoading(false);
    showToast(`Loaded "${result.title}" from URL`);
  } catch (err) {
    setLoading(false);
    showToast(`Could not load URL PDF (check CORS/link): ${err.message}`);
  }
}

/* ==========================================================================
   Publish / Share / Embed Helpers
   ========================================================================== */
function refreshPublishOutputs() {
  const startPage = Math.max(
    1,
    Math.min(state.book.pages.length || 1, Number($('#shareStartPage').value) || 1)
  );
  const minimal = $('#shareMinimalToggle').checked;

  const shareUrl = buildShareUrl({
    settings: state.settings,
    sampleId: state.book.sourceType === 'sample' ? state.book.sampleId : null,
    pdfUrl: state.book.sourceType === 'pdf-url' ? state.book.pdfUrl : null,
    startPage,
    minimal,
  });
  $('#shareUrlOutput').value = shareUrl;

  const note = $('#shareStatusNote');
  if (state.book.sourceType === 'pdf-file') {
    note.innerHTML =
      '<strong>Local PDF detected:</strong> This link shares your custom theme &amp; settings. To share your uploaded PDF pages directly with anyone, download the <strong>Standalone HTML Flipbook</strong> (host free on Netlify, GitHub Pages, or Drive) or load a hosted PDF URL in Library.';
  } else if (state.book.sourceType === 'pdf-url') {
    note.innerHTML =
      '<strong>Ready to share!</strong> Your hosted PDF URL and every customization are encoded directly inside this link.';
  } else {
    note.innerHTML =
      '<strong>Ready to share!</strong> Sample publication, theme, animation, layout, and starting page are encoded right in this link.';
  }

  const embedCode = buildEmbedSnippet({
    url: buildShareUrl({
      settings: state.settings,
      sampleId: state.book.sourceType === 'sample' ? state.book.sampleId : null,
      pdfUrl: state.book.sourceType === 'pdf-url' ? state.book.pdfUrl : null,
      startPage,
      minimal: true,
    }),
    title: state.settings.title,
    width: $('#embedWidth').value || '100%',
    height: $('#embedHeight').value || '620px',
    responsive: $('#embedResponsiveToggle').checked,
    aspectRatio: $('#embedRatio').value || '16 / 10',
  });
  $('#embedCodeOutput').value = embedCode;
}

function openPublishTab(tabName) {
  $$('[data-pub-tab]').forEach((t) =>
    t.classList.toggle('is-active', t.dataset.pubTab === tabName)
  );
  $$('[data-pub-pane]').forEach((p) =>
    p.classList.toggle('is-active', p.dataset.pubPane === tabName)
  );
  refreshPublishOutputs();
  openModal('publishModal');
}

/* ==========================================================================
   Event Wiring
   ========================================================================== */
function bindUIEvents() {
  // Top bar actions
  $('#btnOpenPdf').addEventListener('click', () => $('#pdfFileInput').click());
  $('#modalUploadZone').addEventListener('click', () => $('#pdfFileInput').click());

  $('#pdfFileInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) openPdfFile(file);
    e.target.value = '';
  });

  $('#docTitleInput').addEventListener('input', (e) => {
    state.settings.title = e.target.value;
    state.book.title = e.target.value;
    document.title = `${e.target.value || 'Flipbook'} — FolioPress`;
    saveStudioPrefs(state.settings);
  });

  $('#btnLibrary').addEventListener('click', () => {
    refreshRecentProjects();
    openModal('libraryModal');
  });

  $('#btnLoadPdfUrl').addEventListener('click', () => {
    openPdfFromUrl($('#pdfUrlInput').value);
  });

  // Sample switcher clicks
  $('#sampleGrid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-sample-id]');
    if (!card) return;
    closeModal('libraryModal');
    openSample(card.dataset.sampleId);
  });

  // Recent IndexedDB projects clicks
  $('#recentList').addEventListener('click', async (e) => {
    const openBtn = e.target.closest('[data-open-recent]');
    if (openBtn) {
      const proj = await loadRecentProject(openBtn.dataset.openRecent);
      if (proj?.pdfBuffer) {
        closeModal('libraryModal');
        if (proj.settings) Object.assign(state.settings, proj.settings);
        setLoading(true, 15, `Reopening "${proj.title}"...`);
        try {
          const doc = await loadPdfDocument(proj.pdfBuffer, {
            onProgress: ({ current, total, label }) => {
              setLoading(true, Math.round((current / Math.max(1, total)) * 90) + 8, label);
            },
          });
          mountBook({ ...doc, id: proj.id, title: proj.title }, { sourceType: 'pdf-file' });
          setLoading(false);
          showToast(`Reopened "${proj.title}"`);
        } catch (err) {
          setLoading(false);
          showToast(`Could not reopen PDF: ${err.message}`);
        }
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete-recent]');
    if (delBtn) {
      await deleteRecentProject(delBtn.dataset.deleteRecent);
      refreshRecentProjects();
      showToast('Removed from saved device list');
    }
  });

  // Drawer toggle & tabs
  const drawer = $('#customizerDrawer');
  const toggleDrawer = (force) => {
    const open = force !== undefined ? force : !drawer.classList.contains('is-open');
    drawer.classList.toggle('is-open', open);
    $('#btnToggleCustomize').classList.toggle('is-active', open);
    setTimeout(() => engine?.layout(), 300);
  };
  $('#btnToggleCustomize').addEventListener('click', () => toggleDrawer());
  $('#btnCloseDrawer').addEventListener('click', () => toggleDrawer(false));

  $$('[data-drawer-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.drawerTab;
      $$('[data-drawer-tab]').forEach((t) => t.classList.toggle('is-active', t === tab));
      $$('[data-drawer-pane]').forEach((p) =>
        p.classList.toggle('is-active', p.dataset.drawerPane === target)
      );
    });
  });

  // Motion tab controls
  $('#animationList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-anim]');
    if (!btn) return;
    updateSettings({ animation: btn.dataset.anim });
    showToast(`Animation: ${btn.querySelector('.anim-option-title').textContent}`);
  });
  $('#flipSpeedRange').addEventListener('input', (e) =>
    updateSettings({ flipDuration: Number(e.target.value) })
  );
  $('#autoFlipRange').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    updateSettings({ autoFlipInterval: v });
    if (engine.isAutoFlipping()) engine.startAutoFlip(v);
  });
  $('#toggleHardcover').addEventListener('change', (e) =>
    updateSettings({ hardcover: e.target.checked })
  );
  $('#toggleSound').addEventListener('change', (e) =>
    updateSettings({ soundEnabled: e.target.checked })
  );

  // Layout tab controls
  $('#spreadModeGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-spread]');
    if (btn) updateSettings({ spreadMode: btn.dataset.spread });
  });
  $('#directionGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rtl]');
    if (btn) updateSettings({ rtl: btn.dataset.rtl === 'true' });
  });
  $('#toggleSoloCover').addEventListener('change', (e) =>
    updateSettings({ soloCover: e.target.checked })
  );
  $('#toggleThickness').addEventListener('change', (e) =>
    updateSettings({ showThickness: e.target.checked })
  );
  $('#toggleSpine').addEventListener('change', (e) =>
    updateSettings({ showSpine: e.target.checked })
  );
  $('#togglePaperTexture').addEventListener('change', (e) =>
    updateSettings({ showPaperTexture: e.target.checked })
  );
  $('#shadowRange').addEventListener('input', (e) =>
    updateSettings({ shadowIntensity: Number(e.target.value) })
  );
  $('#spineRange').addEventListener('input', (e) =>
    updateSettings({ spineDepth: Number(e.target.value) })
  );
  $('#radiusRange').addEventListener('input', (e) =>
    updateSettings({ pageRadius: Number(e.target.value) })
  );

  // Theme tab controls
  $('#themeGrid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-theme-id]');
    if (!card) return;
    updateSettings({
      themeId: card.dataset.themeId,
      customBgColor: '',
      customGradient: '',
      customBgImage: '',
    });
  });
  $('#gradientSelect').addEventListener('change', (e) =>
    updateSettings({ customGradient: e.target.value, customBgColor: '', customBgImage: '' })
  );
  $('#customBgPicker').addEventListener('input', (e) =>
    updateSettings({ customBgColor: e.target.value, customGradient: '', customBgImage: '' })
  );
  $('#btnUploadBg').addEventListener('click', () => $('#bgImageInput').click());
  $('#bgImageInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => updateSettings({ customBgImage: String(reader.result) });
    reader.readAsDataURL(file);
    e.target.value = '';
  });
  $('#btnResetBg').addEventListener('click', () =>
    updateSettings({ customBgColor: '', customGradient: '', customBgImage: '' })
  );

  $('#accentSwatches').addEventListener('click', (e) => {
    const sw = e.target.closest('[data-accent]');
    if (sw) updateSettings({ accent: sw.dataset.accent });
  });
  $('#accentPickerNative').addEventListener('input', (e) =>
    updateSettings({ accent: e.target.value })
  );
  $('#chromeModeGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-chrome]');
    if (btn) updateSettings({ chromeMode: btn.dataset.chrome });
  });

  // Brand tab controls
  $('#brandTextInput').addEventListener('input', (e) =>
    updateSettings({ brandText: e.target.value })
  );
  $('#btnUploadLogo').addEventListener('click', () => $('#brandLogoInput').click());
  $('#brandLogoInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => updateSettings({ brandLogoDataUrl: String(reader.result) });
    reader.readAsDataURL(file);
    e.target.value = '';
  });
  $('#btnClearLogo').addEventListener('click', () =>
    updateSettings({ brandLogoDataUrl: '', brandText: '' })
  );
  $('#toggleMinimalPreview').addEventListener('change', (e) => {
    updateSettings({ minimalControls: e.target.checked });
    setTimeout(() => engine.layout(), 80);
  });
  $('#btnExitMinimal').addEventListener('click', () => {
    updateSettings({ minimalControls: false });
    setTimeout(() => engine.layout(), 80);
  });
  $('#btnExportPreset').addEventListener('click', () => {
    downloadPresetJson(state.settings);
    showToast('Saved style preset JSON');
  });
  $('#btnImportPreset').addEventListener('click', () => $('#presetJsonInput').click());
  $('#presetJsonInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        updateSettings({ ...DEFAULT_SETTINGS, ...parsed, title: state.settings.title });
        showToast('Applied style preset');
      } catch {
        showToast('Invalid preset JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
  $('#btnResetDefaults').addEventListener('click', () => {
    updateSettings({ ...DEFAULT_SETTINGS, title: state.book.title });
    showToast('Reset to Studio defaults');
  });

  // Reader Dock & Edge Navigation
  const goPrevVisual = () => (state.settings.rtl ? engine.next() : engine.prev());
  const goNextVisual = () => (state.settings.rtl ? engine.prev() : engine.next());
  $('#btnEdgePrev').addEventListener('click', goPrevVisual);
  $('#btnEdgeNext').addEventListener('click', goNextVisual);
  $('#btnPrev').addEventListener('click', () => engine.prev());
  $('#btnNext').addEventListener('click', () => engine.next());
  $('#btnFirst').addEventListener('click', () => engine.first());
  $('#btnLast').addEventListener('click', () => engine.last());

  $('#pageJumpInput').addEventListener('change', (e) => {
    const val = parseInt(e.target.value, 10);
    if (!Number.isNaN(val)) engine.goToPage(val, true);
  });
  $('#pageScrubber').addEventListener('input', (e) => {
    engine.goToPage(Number(e.target.value), false);
  });

  $('#btnZoomIn').addEventListener('click', () => engine.setZoom(engine.zoom + 0.25));
  $('#btnZoomOut').addEventListener('click', () => engine.setZoom(engine.zoom - 0.25));
  $('#btnZoomReset').addEventListener('click', () => engine.resetZoom());

  $('#btnToggleThumbs').addEventListener('click', (e) => {
    const ribbon = $('#thumbRibbon');
    const open = ribbon.classList.toggle('is-open');
    e.currentTarget.classList.toggle('is-active', open);
  });

  $('#thumbRibbon').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-goto-page]');
    if (chip) engine.goToPage(Number(chip.dataset.gotoPage), true);
  });

  $('#btnOpenOverview').addEventListener('click', () => openModal('overviewModal'));
  $('#overviewGrid').addEventListener('click', async (e) => {
    const rotBtn = e.target.closest('[data-rotate-page]');
    if (rotBtn) {
      e.stopPropagation();
      const idx = Number(rotBtn.dataset.rotatePage);
      const updated = await rotatePageDataUrl(state.book.pages[idx], 90);
      state.book.pages[idx] = updated;
      state.book.hasRotations = true;
      engine.updatePage(idx, updated);
      renderThumbnails(engine.getCurrentPageNumber());
      showToast(`Rotated page ${idx + 1}`);
      return;
    }
    const item = e.target.closest('[data-overview-page]');
    if (item) {
      engine.goToPage(Number(item.dataset.overviewPage), true);
      closeModal('overviewModal');
    }
  });

  $('#btnAutoFlip').addEventListener('click', () => {
    if (engine.isAutoFlipping()) {
      engine.stopAutoFlip();
    } else {
      engine.startAutoFlip(state.settings.autoFlipInterval);
    }
  });

  $('#btnSoundToggle').addEventListener('click', () => {
    updateSettings({ soundEnabled: !state.settings.soundEnabled });
  });

  $('#btnFullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.();
    }
  });

  // Publish / Share / Embed modal
  $('#btnOpenShare').addEventListener('click', () => openPublishTab('share'));
  $('#btnOpenDownload').addEventListener('click', () => openPublishTab('download'));

  $$('[data-pub-tab]').forEach((t) => {
    t.addEventListener('click', () => openPublishTab(t.dataset.pubTab));
  });

  $('#btnDownloadHtml').addEventListener('click', () => {
    showToast('Building standalone offline HTML flipbook...');
    setTimeout(() => {
      downloadStandaloneHtml({
        pages: state.book.pages,
        settings: state.settings,
        aspectRatio: state.book.aspectRatio,
      });
      showToast('Downloaded standalone .html flipbook');
    }, 60);
  });

  $('#btnDownloadPdf').addEventListener('click', () => {
    if (state.book.rawBuffer && !state.book.hasRotations) {
      downloadOriginalPdf(state.book.rawBuffer, state.settings.title);
    } else {
      downloadPagesAsPdf(state.book.pages, state.settings.title);
    }
    showToast('Downloaded PDF file');
  });

  $('#btnPrintBook').addEventListener('click', () => {
    const ok = printPublication(state.book.pages, state.settings.title);
    if (!ok) showToast('Allow pop-ups to open print view');
  });

  $('#btnDownloadPresetModal').addEventListener('click', () => {
    downloadPresetJson(state.settings);
    showToast('Saved style preset JSON');
  });

  ['#shareStartPage', '#shareMinimalToggle', '#embedRatio', '#embedWidth', '#embedHeight', '#embedResponsiveToggle']
    .forEach((sel) => {
      $(sel).addEventListener('input', refreshPublishOutputs);
      $(sel).addEventListener('change', refreshPublishOutputs);
    });

  $('#btnCopyShareUrl').addEventListener('click', () =>
    copyText($('#shareUrlOutput').value, 'Share link copied!')
  );
  $('#btnOpenSharePreview').addEventListener('click', () => {
    window.open($('#shareUrlOutput').value, '_blank');
  });
  $('#btnCopyEmbed').addEventListener('click', () =>
    copyText($('#embedCodeOutput').value, 'Embed code copied!')
  );

  // Close modal buttons & backdrop click
  $$('[data-close-modal]').forEach((btn) =>
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal))
  );
  $$('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.classList.remove('is-open');
    });
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'Escape') {
      $$('.modal-backdrop.is-open').forEach((m) => m.classList.remove('is-open'));
      return;
    }
    if (e.key === 'ArrowRight') goNextVisual();
    if (e.key === 'ArrowLeft') goPrevVisual();
    if (e.key === 'Home') engine.first();
    if (e.key === 'End') engine.last();
    if (e.key === '+' || e.key === '=') engine.setZoom(engine.zoom + 0.25);
    if (e.key === '-') engine.setZoom(engine.zoom - 0.25);
    if (e.key === '0') engine.resetZoom();
  });

  // Global drag-and-drop PDF anywhere on window
  let dragDepth = 0;
  const overlay = $('#dropOverlay');
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    overlay.classList.add('is-active');
  });
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) overlay.classList.remove('is-active');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    overlay.classList.remove('is-active');
    const file = e.dataTransfer?.files?.[0];
    if (file) openPdfFile(file);
  });
}

/* ==========================================================================
   Bootstrap
   ========================================================================== */
async function init() {
  const savedPrefs = loadStudioPrefs();
  if (savedPrefs) {
    Object.assign(state.settings, savedPrefs);
  }

  // On narrow screens, start with drawer closed so the book breathes immediately
  if (window.innerWidth < 1080) {
    $('#customizerDrawer').classList.remove('is-open');
    $('#btnToggleCustomize').classList.remove('is-active');
  }

  renderStaticPickers();

  engine = new FlipbookEngine($('#flipbookMount'), {
    onStateChange: (info) => {
      $('#pageJumpInput').value = info.rangeLabel;
      $('#pageTotalLabel').textContent = String(info.pageCount);
      $('#pageScrubber').value = String(info.currentPage);
      $('#btnZoomReset').textContent = `${Math.round(info.zoom * 100)}%`;

      const canPrev = info.canPrev;
      const canNext = info.canNext;
      $('#btnFirst').disabled = !canPrev;
      $('#btnPrev').disabled = !canPrev;
      $('#btnNext').disabled = !canNext;
      $('#btnLast').disabled = !canNext;

      $('#btnEdgePrev').disabled = state.settings.rtl ? !canNext : !canPrev;
      $('#btnEdgeNext').disabled = state.settings.rtl ? !canPrev : !canNext;

      const autoBtn = $('#btnAutoFlip');
      autoBtn.classList.toggle('is-active', info.isAutoFlipping);
      autoBtn.innerHTML = info.isAutoFlipping
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;

      updateActiveThumb(info.currentPage);
    },
  });

  bindUIEvents();
  syncControlsFromSettings();

  // Check URL hash (#cfg=...) or ?pdf=... query for shared/embedded links
  const hashMatch = window.location.hash.match(/cfg=([^&]+)/);
  const urlParams = new URLSearchParams(window.location.search);
  const queryPdf = urlParams.get('pdf');

  if (hashMatch) {
    const decoded = decodeShareConfig(hashMatch[1]);
    if (decoded) {
      Object.assign(state.settings, decoded.settings);
      if (decoded.settings.minimalControls) {
        $('#customizerDrawer').classList.remove('is-open');
        $('#btnToggleCustomize').classList.remove('is-active');
      }
      syncControlsFromSettings();
      if (decoded.pdfUrl) {
        await openPdfFromUrl(decoded.pdfUrl, decoded.startPage);
        return;
      }
      if (decoded.sampleId) {
        await openSample(decoded.sampleId, decoded.startPage);
        return;
      }
    }
  }

  if (queryPdf) {
    await openPdfFromUrl(queryPdf, 1);
    return;
  }

  await openSample('form-light', 1);
}

init();
