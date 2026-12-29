/* ==========================================================================
   FolioPress — Export, Download, Share & Embed Utilities
   - Standalone single-file offline HTML flipbook generator (zero watermark)
   - Zero-dependency spec-compliant JPEG-to-PDF 1.4 binary builder
   - Responsive iframe embed snippet generator
   - URL config share link generator
   - Clean print-ready publication renderer
   ========================================================================== */

import { getThemeById, computeEffectiveChrome, encodeShareConfig } from './themes.js';

function sanitizeFilename(name) {
  return (name || 'flipbook')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'flipbook';
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ==========================================================================
   1. Shareable URL Generator
   ========================================================================== */
export function buildShareUrl({ settings, sampleId, pdfUrl, startPage = 1, minimal = false }) {
  const base = window.location.href.split('#')[0].split('?')[0];
  const extra = { pg: startPage };
  if (sampleId && !pdfUrl) extra.s = sampleId;
  if (pdfUrl) extra.p = pdfUrl;
  const effective = minimal ? { ...settings, minimalControls: true } : settings;
  const cfg = encodeShareConfig(effective, extra);
  return `${base}#cfg=${cfg}`;
}

/* ==========================================================================
   2. Responsive Iframe Embed Code Generator
   ========================================================================== */
export function buildEmbedSnippet({
  url,
  title = 'Interactive Flipbook',
  width = '100%',
  height = '620px',
  responsive = true,
  aspectRatio = '16 / 10',
}) {
  const safeUrl = escapeHtml(url);
  const safeTitle = escapeHtml(title);

  if (responsive) {
    return `<div style="position:relative;width:100%;max-width:100%;aspect-ratio:${escapeHtml(aspectRatio)};border-radius:10px;overflow:hidden;box-shadow:0 12px 36px rgba(0,0,0,0.14);">
  <iframe src="${safeUrl}" title="${safeTitle}" style="position:absolute;inset:0;width:100%;height:100%;border:0;" allow="fullscreen" allowfullscreen loading="lazy"></iframe>
</div>`;
  }

  return `<iframe src="${safeUrl}" title="${safeTitle}" width="${escapeHtml(width)}" height="${escapeHtml(height)}" style="border:0;border-radius:10px;box-shadow:0 12px 36px rgba(0,0,0,0.14);" allow="fullscreen" allowfullscreen loading="lazy"></iframe>`;
}

/* ==========================================================================
   3. Original PDF or Zero-Dependency Rendered Pages -> PDF 1.4 Downloader
   ========================================================================== */
function dataUrlToUint8(dataUrl) {
  const b64 = dataUrl.split(',')[1];
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

export function downloadOriginalPdf(rawBuffer, title) {
  const blob = new Blob([rawBuffer], { type: 'application/pdf' });
  triggerDownload(blob, `${sanitizeFilename(title)}.pdf`);
}

export function downloadPagesAsPdf(pages, title = 'publication') {
  // Build a genuine, lightweight PDF 1.4 wrapping each JPEG page directly via /DCTDecode
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0]; // object 0 is reserved
  let byteLength = 0;

  const pushBytes = (bytes) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const pushStr = (s) => pushBytes(encoder.encode(s));

  const startObj = (num) => {
    offsets[num] = byteLength;
    pushStr(`${num} 0 obj\n`);
  };
  const endObj = () => pushStr('\nendobj\n');

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const n = pages.length;
  // Obj 1: Catalog, Obj 2: Pages
  const pageObjNums = [];
  let nextObj = 3;
  const pageEntries = pages.map((p) => {
    const imgObj = nextObj++;
    const contentObj = nextObj++;
    const pageObj = nextObj++;
    pageObjNums.push(pageObj);
    return { p, imgObj, contentObj, pageObj };
  });

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>');
  endObj();

  startObj(2);
  pushStr(`<< /Type /Pages /Kids [${pageObjNums.map((num) => `${num} 0 R`).join(' ')}] /Count ${n} >>`);
  endObj();

  for (const { p, imgObj, contentObj, pageObj } of pageEntries) {
    const jpeg = dataUrlToUint8(p.src);
    // Fit page comfortably to standard PDF points (max side ~ 792pt = 11in)
    const ptScale = 595 / p.width;
    const ptW = Math.round(p.width * ptScale * 100) / 100;
    const ptH = Math.round(p.height * ptScale * 100) / 100;

    startObj(imgObj);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
    );
    pushBytes(jpeg);
    pushStr('\nendstream');
    endObj();

    const content = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im0 Do\nQ\n`;
    const cBytes = encoder.encode(content);
    startObj(contentObj);
    pushStr(`<< /Length ${cBytes.length} >>\nstream\n`);
    pushBytes(cBytes);
    pushStr('endstream');
    endObj();

    startObj(pageObj);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>`
    );
    endObj();
  }

  const xrefOffset = byteLength;
  const totalObjs = nextObj;
  pushStr(`xref\n0 ${totalObjs}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < totalObjs; i++) {
    const off = String(offsets[i] || 0).padStart(10, '0');
    pushStr(`${off} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const blob = new Blob(chunks, { type: 'application/pdf' });
  triggerDownload(blob, `${sanitizeFilename(title)}.pdf`);
}

/* ==========================================================================
   4. Standalone Single-File Offline Interactive HTML Flipbook Exporter
   Zero ads, zero watermarks, works offline anywhere!
   ========================================================================== */
export function downloadStandaloneHtml({ pages, settings, aspectRatio = 0.75 }) {
  const theme = getThemeById(settings.themeId);
  const chrome = computeEffectiveChrome(settings);
  const bgVal = settings.customBgImage
    ? `url("${settings.customBgImage}")`
    : settings.customGradient || settings.customBgColor || theme.gradient;
  const bgBase = settings.customBgColor || theme.bg;
  const isDark = chrome === 'dark';

  const safeTitle = escapeHtml(settings.title || 'Digital Flipbook');
  const embeddedData = JSON.stringify({
    title: settings.title || 'Digital Flipbook',
    aspectRatio,
    animation: settings.animation || 'curl',
    flipDuration: settings.flipDuration || 720,
    hardcover: Boolean(settings.hardcover),
    spreadMode: settings.spreadMode || 'auto',
    rtl: Boolean(settings.rtl),
    soloCover: settings.soloCover !== false,
    showThickness: settings.showThickness !== false,
    showSpine: settings.showSpine !== false,
    accent: settings.accent || '#B84A32',
    shadowIntensity: settings.shadowIntensity ?? 0.65,
    spineDepth: settings.spineDepth ?? 0.7,
    pageRadius: settings.pageRadius ?? 3,
    brandText: settings.brandText || '',
    allowDownload: settings.allowDownloadInShare !== false,
    pages: pages.map((p) => ({ num: p.number, src: p.src, w: p.width, h: p.height })),
  });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    :root {
      --accent: ${settings.accent || '#B84A32'};
      --desk-bg: ${bgBase};
      --chrome: ${isDark ? 'rgba(26,25,24,0.88)' : 'rgba(250,248,244,0.9)'};
      --border: ${isDark ? 'rgba(255,250,242,0.14)' : 'rgba(28,27,25,0.12)'};
      --text: ${isDark ? '#F4F0E8' : '#1C1B19'};
      --muted: ${isDark ? '#B9B2A5' : '#5B574F'};
      --shadow: ${settings.shadowIntensity ?? 0.65};
      --spine: ${settings.spineDepth ?? 0.7};
      --radius: ${settings.pageRadius ?? 3}px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: var(--text); background: var(--desk-bg); }
    .desk { position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background-color: var(--desk-bg); background-image: ${bgVal}; background-size: cover; background-position: center; overflow: hidden; user-select: none; }
    .header-title { position: fixed; top: 14px; left: 18px; z-index: 20; font-size: 13px; font-weight: 600; padding: 6px 12px; border-radius: 999px; background: var(--chrome); border: 1px solid var(--border); backdrop-filter: blur(12px); }
    .camera { transform-origin: center; transition: transform 0.22s ease; }
    .stage { position: relative; perspective: 2200px; transform-style: preserve-3d; }
    .ground { position: absolute; inset: 4px 2px -8px 2px; border-radius: 6px; box-shadow: 0 32px 68px -18px rgba(0,0,0,calc(var(--shadow)*0.45)), 0 12px 28px -10px rgba(0,0,0,calc(var(--shadow)*0.25)); pointer-events: none; transition: left 0.3s ease, right 0.3s ease; }
    .spread { position: relative; width: 100%; height: 100%; display: flex; z-index: 2; transform-style: preserve-3d; }
    .spread.solo { justify-content: center; }
    .page { position: relative; width: 50%; height: 100%; overflow: hidden; background: #fff; flex-shrink: 0; }
    .page.single { width: 100%; border-radius: var(--radius); }
    .page.solo { width: 50%; border-radius: var(--radius); }
    .page.left { border-radius: var(--radius) 0 0 var(--radius); }
    .page.right { border-radius: 0 var(--radius) var(--radius) 0; }
    .page img { width: 100%; height: 100%; object-fit: contain; display: block; background: #fff; }
    .shade { position: absolute; top: 0; bottom: 0; width: 32%; pointer-events: none; }
    .shade.l { right: 0; background: linear-gradient(to left, rgba(20,16,12,calc(var(--spine)*0.24)), transparent); }
    .shade.r { left: 0; background: linear-gradient(to right, rgba(20,16,12,calc(var(--spine)*0.22)), transparent); }
    .flip-layer { position: absolute; inset: 0; pointer-events: none; z-index: 10; transform-style: preserve-3d; }
    .leaf { position: absolute; top: 0; width: 50%; height: 100%; transform-style: preserve-3d; }
    .leaf.next { left: 50%; transform-origin: left center; }
    .leaf.prev { left: 0; transform-origin: right center; }
    .face { position: absolute; inset: 0; backface-visibility: hidden; overflow: hidden; background: #fff; }
    .face img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .face.back { transform: rotateY(180deg); }
    .face .lit { position: absolute; inset: 0; pointer-events: none; }
    .nav { position: fixed; top: 50%; transform: translateY(-50%); width: 42px; height: 42px; border-radius: 50%; border: 1px solid var(--border); background: var(--chrome); color: var(--text); font-size: 20px; cursor: pointer; z-index: 20; backdrop-filter: blur(12px); }
    .nav:disabled { opacity: 0.35; cursor: not-allowed; }
    .nav.prev { left: 16px; }
    .nav.next { right: 16px; }
    .dock { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; background: var(--chrome); border: 1px solid var(--border); backdrop-filter: blur(16px); box-shadow: 0 10px 30px rgba(0,0,0,0.18); z-index: 25; }
    .dock button { width: 30px; height: 30px; border: 0; border-radius: 50%; background: transparent; color: var(--text); cursor: pointer; font-size: 14px; }
    .dock button:hover:not(:disabled) { background: rgba(128,128,128,0.16); }
    .dock button:disabled { opacity: 0.35; cursor: not-allowed; }
    .count { font-size: 12px; font-weight: 600; color: var(--muted); padding: 0 8px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .sep { width: 1px; height: 16px; background: var(--border); }
    .zone { position: absolute; top: 0; bottom: 0; width: 18%; z-index: 12; cursor: pointer; }
    .zone.l { left: 0; } .zone.r { right: 0; }
  </style>
</head>
<body>
  <div class="desk" id="desk">
    <div class="header-title" id="titleBadge"></div>
    <button class="nav prev" id="btnPrevEdge" aria-label="Previous">&#8249;</button>
    <button class="nav next" id="btnNextEdge" aria-label="Next">&#8250;</button>
    <div class="camera" id="camera">
      <div class="stage" id="stage">
        <div class="ground" id="ground"></div>
        <div class="spread" id="spread"></div>
        <div class="flip-layer" id="flipLayer"></div>
        <div class="zone l" id="zoneL"></div>
        <div class="zone r" id="zoneR"></div>
      </div>
    </div>
    <div class="dock">
      <button id="btnFirst" title="First page">&#171;</button>
      <button id="btnPrev" title="Previous page">&#8249;</button>
      <span class="count" id="counter">1 / 1</span>
      <button id="btnNext" title="Next page">&#8250;</button>
      <button id="btnLast" title="Last page">&#187;</button>
      <span class="sep"></span>
      <button id="btnZoomOut" title="Zoom out">&#8722;</button>
      <button id="btnZoomIn" title="Zoom in">+</button>
      <button id="btnFs" title="Fullscreen">&#x26F6;</button>
    </div>
  </div>
  <script>
    const DATA = ${embeddedData};
    const pages = DATA.pages;
    let spreads = [];
    let idx = 0;
    let mode = 'double';
    let zoom = 1;
    let flipping = false;

    const stage = document.getElementById('stage');
    const spreadEl = document.getElementById('spread');
    const flipLayer = document.getElementById('flipLayer');
    const ground = document.getElementById('ground');
    const counter = document.getElementById('counter');
    const camera = document.getElementById('camera');
    const titleBadge = document.getElementById('titleBadge');

    titleBadge.textContent = DATA.brandText ? DATA.brandText + ' · ' + DATA.title : DATA.title;

    function buildSpreads() {
      spreads = [];
      if (mode === 'single') {
        pages.forEach(p => spreads.push([p]));
        return;
      }
      let i = 0;
      if (DATA.soloCover) { spreads.push([null, pages[0], 'solo']); i = 1; }
      while (i < pages.length) {
        if (DATA.soloCover && i === pages.length - 1 && pages.length > 1) {
          spreads.push([pages[i], null, 'solo']); break;
        }
        const a = pages[i] || null, b = pages[i + 1] || null;
        spreads.push(DATA.rtl ? [b, a] : [a, b]);
        i += 2;
      }
    }

    function mkPage(p, cls) {
      const d = document.createElement('div');
      d.className = 'page ' + cls;
      if (!p) { d.style.background = 'transparent'; return d; }
      const img = document.createElement('img');
      img.src = p.src; img.alt = 'Page ' + p.num;
      d.appendChild(img);
      if (DATA.showSpine && cls === 'left') d.insertAdjacentHTML('beforeend', '<div class="shade l"></div>');
      if (DATA.showSpine && cls === 'right') d.insertAdjacentHTML('beforeend', '<div class="shade r"></div>');
      return d;
    }

    function render(sp, target = spreadEl) {
      target.innerHTML = '';
      if (mode === 'single') {
        target.classList.remove('solo');
        target.appendChild(mkPage(sp[0], 'single'));
        return;
      }
      if (sp[2] === 'solo') {
        target.classList.add('solo');
        target.appendChild(mkPage(sp[0] || sp[1], 'solo'));
        return;
      }
      target.classList.remove('solo');
      target.appendChild(mkPage(sp[0], 'left'));
      target.appendChild(mkPage(sp[1], 'right'));
    }

    function updateUI() {
      const sp = spreads[idx];
      const solo = mode === 'double' && sp[2] === 'solo';
      ground.style.left = solo ? '25%' : '2px';
      ground.style.right = solo ? '25%' : '2px';
      const nums = sp.filter(x => x && x.num).map(x => x.num).sort((a,b) => a - b);
      counter.textContent = (nums.length > 1 ? nums[0] + '–' + nums[1] : (nums[0] || 1)) + ' / ' + pages.length;
      const canP = idx > 0, canN = idx < spreads.length - 1;
      document.getElementById('btnFirst').disabled = !canP;
      document.getElementById('btnPrev').disabled = !canP;
      document.getElementById('btnPrevEdge').disabled = !canP;
      document.getElementById('btnNext').disabled = !canN;
      document.getElementById('btnNextEdge').disabled = !canN;
      document.getElementById('btnLast').disabled = !canN;
    }

    function layout() {
      const narrow = window.innerWidth < 740;
      const nextMode = DATA.spreadMode === 'auto' ? (narrow ? 'single' : 'double') : DATA.spreadMode;
      if (nextMode !== mode) {
        const curNum = (spreads[idx]?.find(x => x && x.num)?.num) || 1;
        mode = nextMode; buildSpreads();
        idx = Math.max(0, spreads.findIndex(s => s.some(x => x && x.num === curNum)));
      }
      const padX = narrow ? 56 : 120, padY = 120;
      const ar = mode === 'single' ? DATA.aspectRatio : DATA.aspectRatio * 2;
      let w = window.innerWidth - padX, h = w / ar;
      if (h > window.innerHeight - padY) { h = window.innerHeight - padY; w = h * ar; }
      stage.style.width = Math.round(w) + 'px';
      stage.style.height = Math.round(h) + 'px';
      render(spreads[idx]);
      updateUI();
    }

    function go(nextIdx, dir) {
      if (flipping || nextIdx < 0 || nextIdx >= spreads.length || nextIdx === idx) return;
      const from = spreads[idx], to = spreads[nextIdx];
      const vDir = DATA.rtl ? (dir === 'next' ? 'prev' : 'next') : dir;
      const dur = Math.max(280, DATA.flipDuration);
      flipping = true;

      const done = () => { flipLayer.innerHTML = ''; idx = nextIdx; render(spreads[idx]); updateUI(); flipping = false; };

      if (DATA.animation === 'slide' || DATA.animation === 'fade' || mode === 'single' || from[2] || to[2]) {
        const clone = document.createElement('div');
        clone.className = 'spread';
        clone.style.position = 'absolute'; clone.style.inset = '0';
        render(from, clone);
        flipLayer.appendChild(clone);
        render(to);
        const frames = DATA.animation === 'slide'
          ? [{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(' + (vDir === 'next' ? '-100%' : '100%') + ')', opacity: 0.7 }]
          : [{ opacity: 1 }, { opacity: 0 }];
        clone.animate(frames, { duration: Math.round(dur * 0.7), easing: 'cubic-bezier(.25,.85,.3,1)', fill: 'forwards' }).onfinish = done;
        return;
      }

      const bL = vDir === 'next' ? from[0] : to[0];
      const bR = vDir === 'next' ? to[1] : from[1];
      render([bL, bR]);

      const leaf = document.createElement('div');
      leaf.className = 'leaf ' + vDir;
      const fP = vDir === 'next' ? from[1] : from[0];
      const bP = vDir === 'next' ? to[0] : to[1];
      leaf.innerHTML = '<div class="face front">' + (fP ? '<img src="' + fP.src + '">' : '') + '<div class="lit"></div></div><div class="face back">' + (bP ? '<img src="' + bP.src + '">' : '') + '<div class="lit"></div></div>';
      flipLayer.appendChild(leaf);
      const t0 = performance.now();
      const tick = (now) => {
        const raw = Math.min(1, (now - t0) / dur);
        const p = 1 - Math.pow(1 - raw, 3);
        const ang = vDir === 'next' ? -180 * p : 180 * p;
        const mid = Math.sin(p * Math.PI);
        leaf.style.transform = 'rotateY(' + ang + 'deg) translateZ(' + (mid * 18) + 'px)';
        if (raw < 1) requestAnimationFrame(tick); else done();
      };
      requestAnimationFrame(tick);
    }

    const prev = () => go(idx - 1, 'prev');
    const next = () => go(idx + 1, 'next');
    document.getElementById('btnFirst').onclick = () => go(0, 'prev');
    document.getElementById('btnLast').onclick = () => go(spreads.length - 1, 'next');
    document.getElementById('btnPrev').onclick = prev;
    document.getElementById('btnNext').onclick = next;
    document.getElementById('btnPrevEdge').onclick = prev;
    document.getElementById('btnNextEdge').onclick = next;
    document.getElementById('zoneL').onclick = () => DATA.rtl ? next() : prev();
    document.getElementById('zoneR').onclick = () => DATA.rtl ? prev() : next();
    document.getElementById('btnZoomIn').onclick = () => { zoom = Math.min(2.2, zoom + 0.25); camera.style.transform = 'scale(' + zoom + ')'; };
    document.getElementById('btnZoomOut').onclick = () => { zoom = Math.max(0.75, zoom - 0.25); camera.style.transform = 'scale(' + zoom + ')'; };
    document.getElementById('btnFs').onclick = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); };
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') DATA.rtl ? prev() : next();
      if (e.key === 'ArrowLeft') DATA.rtl ? next() : prev();
    });
    window.addEventListener('resize', layout);
    buildSpreads();
    layout();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(settings.title)}-flipbook.html`);
}

/* ==========================================================================
   5. Clean Print Window
   ========================================================================== */
export function printPublication(pages, title = 'Publication') {
  const win = window.open('', '_blank');
  if (!win) return false;
  const imgTags = pages
    .map(
      (p) =>
        `<div class="sheet"><img src="${p.src}" alt="Page ${p.number}" /></div>`
    )
    .join('');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} — Print</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #fff; }
    .sheet { page-break-after: always; display: flex; align-items: center; justify-content: center; width: 100%; height: 100vh; }
    .sheet:last-child { page-break-after: auto; }
    img { max-width: 100%; max-height: 100vh; object-fit: contain; display: block; }
    @media print { .sheet { height: auto; min-height: 98vh; } }
  </style>
</head>
<body>${imgTags}<script>window.onload=()=>setTimeout(()=>window.print(),250);</script></body>
</html>`);
  win.document.close();
  return true;
}

/* ==========================================================================
   6. Export / Import Style Preset JSON
   ========================================================================== */
export function downloadPresetJson(settings) {
  const { customBgImage, brandLogoDataUrl, ...clean } = settings;
  const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${sanitizeFilename(settings.title)}-preset.json`);
}
