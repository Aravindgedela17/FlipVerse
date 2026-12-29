/* ==========================================================================
   FolioPress — Physics-Driven 3D Flipbook Engine
   5 Animation Modes: curl | hardcover | slide | fade | accordion
   Supports pointer drag corner-turns, keyboard, RTL, solo cover,
   double/single/auto spread, dynamic page stacks, zoom & pan.
   ========================================================================== */

import { playPageFlipSound } from './sound.js';

export class FlipbookEngine {
  constructor(containerEl, { onStateChange = () => {} } = {}) {
    this.container = containerEl;
    this.onStateChange = onStateChange;

    this.pages = [];
    this.aspectRatio = 0.75; // width / height of a single page
    this.spreadIndex = 0; // index into this.spreads array
    this.spreads = [];

    this.options = {
      animation: 'curl',
      flipDuration: 720,
      hardcover: false,
      spreadMode: 'auto', // 'auto' | 'double' | 'single'
      rtl: false,
      soloCover: true,
      showThickness: true,
      showSpine: true,
      soundEnabled: false,
    };

    // Camera (zoom & pan)
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.isPanning = false;
    this.panStart = { x: 0, y: 0, px: 0, py: 0 };

    // Interaction state
    this.isFlipping = false;
    this.activeDrag = null;
    this.autoFlipTimer = null;
    this.effectiveMode = 'double';

    this._buildDOM();
    this._bindEvents();
  }

  _buildDOM() {
    this.container.innerHTML = '';

    this.camera = document.createElement('div');
    this.camera.className = 'book-camera';

    this.stage = document.createElement('div');
    this.stage.className = 'book-stage';

    this.coverFrame = document.createElement('div');
    this.coverFrame.className = 'book-cover-frame';

    this.groundShadow = document.createElement('div');
    this.groundShadow.className = 'book-ground-shadow';

    this.stackLeft = document.createElement('div');
    this.stackLeft.className = 'book-stack book-stack-left';

    this.stackRight = document.createElement('div');
    this.stackRight.className = 'book-stack book-stack-right';

    this.spreadEl = document.createElement('div');
    this.spreadEl.className = 'book-spread';

    this.gutterLine = document.createElement('div');
    this.gutterLine.className = 'book-gutter-line';

    this.flipLayer = document.createElement('div');
    this.flipLayer.className = 'flip-overlay-layer';

    this.zonePrev = document.createElement('div');
    this.zonePrev.className = 'page-turn-zone page-turn-zone-prev';
    this.zonePrev.setAttribute('aria-label', 'Previous page');

    this.zoneNext = document.createElement('div');
    this.zoneNext.className = 'page-turn-zone page-turn-zone-next';
    this.zoneNext.setAttribute('aria-label', 'Next page');

    this.cuePrev = document.createElement('div');
    this.cuePrev.className = 'corner-cue corner-cue-prev';

    this.cueNext = document.createElement('div');
    this.cueNext.className = 'corner-cue corner-cue-next';

    this.stage.append(
      this.coverFrame,
      this.groundShadow,
      this.stackLeft,
      this.stackRight,
      this.spreadEl,
      this.gutterLine,
      this.flipLayer,
      this.zonePrev,
      this.zoneNext,
      this.cuePrev,
      this.cueNext
    );

    this.camera.appendChild(this.stage);
    this.container.appendChild(this.camera);
  }

  _bindEvents() {
    // Resize observer keeps book perfectly scaled in every viewport
    this._ro = new ResizeObserver(() => this.layout());
    this._ro.observe(this.container);

    // Click/Drag on outer turning zones
    this.zoneNext.addEventListener('pointerdown', (e) => this._onZonePointerDown(e, this.options.rtl ? 'prev' : 'next'));
    this.zonePrev.addEventListener('pointerdown', (e) => this._onZonePointerDown(e, this.options.rtl ? 'next' : 'prev'));

    // Wheel zoom (Ctrl/Cmd + wheel or pinch trackpad)
    this.container.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.setZoom(this.zoom * factor);
      }
    }, { passive: false });

    // Double click to zoom toggle
    this.stage.addEventListener('dblclick', (e) => {
      if (e.target.closest('.page-turn-zone')) return;
      this.setZoom(this.zoom > 1.1 ? 1 : 1.75);
    });

    // Pan when zoomed in
    this.container.addEventListener('pointerdown', (e) => {
      if (this.zoom <= 1.01) return;
      if (e.target.closest('button') || e.target.closest('.reader-dock-wrap')) return;
      this.isPanning = true;
      this.camera.classList.add('is-interacting');
      this.container.classList.add('is-panning');
      this.panStart = { x: e.clientX, y: e.clientY, px: this.panX, py: this.panY };
      this.container.setPointerCapture(e.pointerId);
    });

    this.container.addEventListener('pointermove', (e) => {
      if (!this.isPanning) return;
      const dx = e.clientX - this.panStart.x;
      const dy = e.clientY - this.panStart.y;
      this.panX = this.panStart.px + dx;
      this.panY = this.panStart.py + dy;
      this._clampPan();
      this._applyCamera();
    });

    const endPan = () => {
      if (!this.isPanning) return;
      this.isPanning = false;
      this.camera.classList.remove('is-interacting');
      this.container.classList.remove('is-panning');
    };
    this.container.addEventListener('pointerup', endPan);
    this.container.addEventListener('pointercancel', endPan);

    // Touch swipe on mobile when not zoomed
    let touchStartX = null;
    this.stage.addEventListener('touchstart', (e) => {
      if (this.zoom > 1.01 || e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
    }, { passive: true });

    this.stage.addEventListener('touchend', (e) => {
      if (touchStartX === null || this.zoom > 1.01) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 52) {
        if (dx < 0) {
          this.options.rtl ? this.prev() : this.next();
        } else {
          this.options.rtl ? this.next() : this.prev();
        }
      }
    }, { passive: true });
  }

  /* ========================================================================
     Public API
     ======================================================================== */
  loadPages(pages, aspectRatio = 0.75, startPage = 1) {
    this.pages = pages || [];
    this.aspectRatio = aspectRatio || 0.75;
    this.resetZoom();
    this._computeSpreads();
    this.goToPage(startPage, false);
    this.layout();
  }

  updatePage(index, updatedPage) {
    if (index < 0 || index >= this.pages.length) return;
    this.pages[index] = updatedPage;
    if (index === this.getCurrentPageNumber() - 1) {
      this.aspectRatio = updatedPage.width / updatedPage.height;
    }
    this._renderCurrentSpread();
    this.layout();
  }

  setOptions(partial = {}) {
    const needsRebuild =
      (partial.spreadMode !== undefined && partial.spreadMode !== this.options.spreadMode) ||
      (partial.soloCover !== undefined && partial.soloCover !== this.options.soloCover) ||
      (partial.rtl !== undefined && partial.rtl !== this.options.rtl);

    const anchorPage = this.getCurrentPageNumber();
    Object.assign(this.options, partial);

    this.stage.classList.toggle('no-thickness', !this.options.showThickness);
    this.stage.classList.toggle('no-spine', !this.options.showSpine);
    this.stage.classList.toggle('has-hardcover', this.options.hardcover || this.options.animation === 'hardcover');

    if (needsRebuild && this.pages.length > 0) {
      this._computeSpreads();
      this.goToPage(anchorPage, false);
    } else {
      this._renderCurrentSpread();
    }
    this.layout();
    this._emitState();
  }

  layout() {
    if (!this.pages.length) return;
    const rect = this.container.getBoundingClientRect();
    const isNarrow = rect.width < 740;
    const desiredMode =
      this.options.spreadMode === 'auto'
        ? isNarrow ? 'single' : 'double'
        : this.options.spreadMode;

    if (desiredMode !== this.effectiveMode) {
      const anchor = this.getCurrentPageNumber();
      this.effectiveMode = desiredMode;
      this._computeSpreads();
      this.spreadIndex = this._spreadIndexForPage(anchor);
      this._renderCurrentSpread();
    }

    const cs = getComputedStyle(this.container);
    const padCssY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const padX = isNarrow ? 56 : 116;
    const availW = Math.max(220, rect.width - padX);
    const availH = Math.max(240, rect.height - padCssY - 24);

    const isSingle = this.effectiveMode === 'single';
    const spreadAspect = isSingle ? this.aspectRatio : this.aspectRatio * 2;

    let stageW = availW;
    let stageH = stageW / spreadAspect;
    if (stageH > availH) {
      stageH = availH;
      stageW = stageH * spreadAspect;
    }

    this.stage.style.width = `${Math.round(stageW)}px`;
    this.stage.style.height = `${Math.round(stageH)}px`;
    this._updateStacksAndShadow();
  }

  next() {
    if (this.isFlipping || this.spreadIndex >= this.spreads.length - 1) return;
    this._animateToSpread(this.spreadIndex + 1, 'next');
  }

  prev() {
    if (this.isFlipping || this.spreadIndex <= 0) return;
    this._animateToSpread(this.spreadIndex - 1, 'prev');
  }

  first() {
    if (this.isFlipping || this.spreadIndex === 0) return;
    this._animateToSpread(0, 'prev');
  }

  last() {
    const target = this.spreads.length - 1;
    if (this.isFlipping || this.spreadIndex === target) return;
    this._animateToSpread(target, 'next');
  }

  goToPage(pageNumber, animate = true) {
    if (!this.spreads.length) return;
    const clamped = Math.max(1, Math.min(this.pages.length, Number(pageNumber) || 1));
    const targetSpread = this._spreadIndexForPage(clamped);
    if (!animate || targetSpread === this.spreadIndex) {
      this.spreadIndex = targetSpread;
      this._renderCurrentSpread();
      this._emitState();
      return;
    }
    const dir = targetSpread > this.spreadIndex ? 'next' : 'prev';
    this._animateToSpread(targetSpread, dir);
  }

  getCurrentPageNumber() {
    const sp = this.spreads[this.spreadIndex];
    if (!sp) return 1;
    const first = sp.find((p) => p && typeof p === 'object');
    return first ? first.number : 1;
  }

  getVisiblePageRangeLabel() {
    const sp = this.spreads[this.spreadIndex];
    if (!sp) return '0';
    const valid = sp
      .filter((p) => p && typeof p === 'object')
      .map((p) => p.number)
      .sort((a, b) => a - b);
    if (valid.length === 0) return '1';
    if (valid.length === 1) return `${valid[0]}`;
    return `${valid[0]}–${valid[valid.length - 1]}`;
  }

  setZoom(nextZoom) {
    const clamped = Math.max(0.6, Math.min(2.6, Math.round(nextZoom * 100) / 100));
    this.zoom = clamped;
    if (this.zoom <= 1.02) {
      this.panX = 0;
      this.panY = 0;
    } else {
      this._clampPan();
    }
    this.container.classList.toggle('is-zoomed', this.zoom > 1.01);
    this.stage.classList.toggle('is-zoomed-disable', this.zoom > 1.01);
    this._applyCamera();
    this._emitState();
  }

  resetZoom() {
    this.setZoom(1);
  }

  startAutoFlip(intervalSec = 4) {
    this.stopAutoFlip();
    this.autoFlipTimer = setInterval(() => {
      if (this.isFlipping) return;
      if (this.spreadIndex < this.spreads.length - 1) {
        this.next();
      } else {
        this.first();
      }
    }, Math.max(1.5, intervalSec) * 1000);
    this._emitState();
  }

  stopAutoFlip() {
    if (this.autoFlipTimer) {
      clearInterval(this.autoFlipTimer);
      this.autoFlipTimer = null;
      this._emitState();
    }
  }

  isAutoFlipping() {
    return Boolean(this.autoFlipTimer);
  }

  destroy() {
    this.stopAutoFlip();
    this._ro?.disconnect();
  }

  /* ========================================================================
     Spread Calculation
     ======================================================================== */
  _computeSpreads() {
    const n = this.pages.length;
    const spreads = [];
    if (n === 0) {
      this.spreads = [];
      return;
    }

    if (this.effectiveMode === 'single') {
      for (let i = 0; i < n; i++) spreads.push([this.pages[i]]);
    } else {
      let i = 0;
      if (this.options.soloCover) {
        // Front cover centered alone (right side logically in LTR)
        spreads.push([null, this.pages[0], 'solo-front']);
        i = 1;
      }
      while (i < n) {
        if (this.options.soloCover && i === n - 1 && n > 1) {
          spreads.push([this.pages[i], null, 'solo-back']);
          break;
        }
        const p1 = this.pages[i] || null;
        const p2 = this.pages[i + 1] || null;
        spreads.push(this.options.rtl ? [p2, p1] : [p1, p2]);
        i += 2;
      }
    }

    this.spreads = spreads;
    this.spreadIndex = Math.max(0, Math.min(this.spreads.length - 1, this.spreadIndex));
  }

  _spreadIndexForPage(pageNum) {
    const idx = this.spreads.findIndex((sp) =>
      sp.some((item) => item && typeof item === 'object' && item.number === pageNum)
    );
    return idx >= 0 ? idx : 0;
  }

  /* ========================================================================
     DOM Rendering
     ======================================================================== */
  _createPageNode(page, slotClass, isCover = false) {
    const div = document.createElement('div');
    div.className = `book-page ${slotClass}`;
    if (!page) {
      div.classList.add('is-blank');
      return div;
    }
    if (isCover) div.classList.add('is-cover');

    const img = document.createElement('img');
    img.src = page.src;
    img.alt = `Page ${page.number}`;
    img.draggable = false;
    div.appendChild(img);

    if (slotClass.includes('book-page-left')) {
      const shade = document.createElement('div');
      shade.className = 'spine-shade spine-shade-left';
      div.appendChild(shade);
    } else if (slotClass.includes('book-page-right')) {
      const shade = document.createElement('div');
      shade.className = 'spine-shade spine-shade-right';
      div.appendChild(shade);
    }
    return div;
  }

  _renderSpreadInto(el, spreadData) {
    el.innerHTML = '';
    if (!spreadData) return;

    const isSingle = this.effectiveMode === 'single';
    if (isSingle) {
      const page = spreadData[0];
      const isCover = page && (page.number === 1 || page.number === this.pages.length);
      el.appendChild(this._createPageNode(page, 'book-page-single', isCover));
      return;
    }

    const [leftPage, rightPage, flag] = spreadData;
    const isSolo = flag === 'solo-front' || flag === 'solo-back';
    if (isSolo) {
      const page = leftPage || rightPage;
      el.appendChild(this._createPageNode(page, 'book-page-solo', true));
      return;
    }

    const isLeftCover = leftPage && (leftPage.number === 1 || leftPage.number === this.pages.length);
    const isRightCover = rightPage && (rightPage.number === 1 || rightPage.number === this.pages.length);

    el.appendChild(this._createPageNode(leftPage, 'book-page-left', isLeftCover));
    el.appendChild(this._createPageNode(rightPage, 'book-page-right', isRightCover));
  }

  _renderCurrentSpread() {
    const sp = this.spreads[this.spreadIndex];
    const flag = sp?.[2];
    const isSolo = this.effectiveMode === 'double' && (flag === 'solo-front' || flag === 'solo-back');
    const isSingle = this.effectiveMode === 'single';

    this.stage.classList.toggle('is-solo-cover', isSolo);
    this.gutterLine.style.display = isSolo || isSingle ? 'none' : 'block';
    this.coverFrame.style.display = this.options.hardcover || this.options.animation === 'hardcover' ? 'block' : 'none';
    if (isSolo) {
      this.coverFrame.style.left = 'calc(25% - 5px)';
      this.coverFrame.style.right = 'calc(25% - 5px)';
      this.groundShadow.style.left = '25%';
      this.groundShadow.style.right = '25%';
    } else {
      this.coverFrame.style.left = '-5px';
      this.coverFrame.style.right = '-5px';
      this.groundShadow.style.left = '2px';
      this.groundShadow.style.right = '2px';
    }

    this._renderSpreadInto(this.spreadEl, sp);
    this._updateStacksAndShadow();

    // Update hover zone visibility
    const canNext = this.spreadIndex < this.spreads.length - 1;
    const canPrev = this.spreadIndex > 0;
    this.zoneNext.style.display = (this.options.rtl ? canPrev : canNext) ? 'block' : 'none';
    this.zonePrev.style.display = (this.options.rtl ? canNext : canPrev) ? 'block' : 'none';
    this.cueNext.style.display = (this.options.rtl ? canPrev : canNext) ? 'block' : 'none';
    this.cuePrev.style.display = (this.options.rtl ? canNext : canPrev) ? 'block' : 'none';
  }

  _updateStacksAndShadow() {
    const total = Math.max(1, this.spreads.length - 1);
    const sp = this.spreads[this.spreadIndex];
    const flag = sp?.[2];
    const isSolo = this.effectiveMode === 'double' && (flag === 'solo-front' || flag === 'solo-back');
    const isSingle = this.effectiveMode === 'single';

    if (!this.options.showThickness || isSolo || isSingle || this.pages.length <= 2) {
      this.stackLeft.style.width = '0px';
      this.stackRight.style.width = '0px';
      return;
    }

    const maxThickness = Math.min(18, Math.max(4, this.pages.length * 0.75));
    const progress = this.spreadIndex / total;
    const leftW = Math.round(maxThickness * (this.options.rtl ? 1 - progress : progress));
    const rightW = Math.round(maxThickness * (this.options.rtl ? progress : 1 - progress));
    this.stackLeft.style.width = `${leftW}px`;
    this.stackRight.style.width = `${rightW}px`;
  }

  /* ========================================================================
     Pointer Drag Corner Turn
     ======================================================================== */
  _onZonePointerDown(e, logicalDir) {
    if (this.zoom > 1.01 || this.isFlipping) return;
    const targetIdx = logicalDir === 'next' ? this.spreadIndex + 1 : this.spreadIndex - 1;
    if (targetIdx < 0 || targetIdx >= this.spreads.length) return;

    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const stageRect = this.stage.getBoundingClientRect();
    let moved = false;

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        moved = true;
      }
    };

    const onUp = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (!moved) {
        this._animateToSpread(targetIdx, logicalDir);
        return;
      }
      const dx = ev.clientX - startX;
      const visualIsForward = this.options.rtl ? logicalDir === 'prev' : logicalDir === 'next';
      const threshold = Math.min(48, stageRect.width * 0.08);
      if (visualIsForward ? dx < -threshold : dx > threshold) {
        this._animateToSpread(targetIdx, logicalDir);
      } else if (Math.abs(dx) < 18) {
        this._animateToSpread(targetIdx, logicalDir);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  /* ========================================================================
     Multi-Mode Animations (curl | hardcover | slide | fade | accordion)
     ======================================================================== */
  _animateToSpread(targetIdx, logicalDir) {
    if (this.isFlipping || targetIdx === this.spreadIndex) return;
    const fromSpread = this.spreads[this.spreadIndex];
    const toSpread = this.spreads[targetIdx];
    const visualDir = this.options.rtl
      ? (logicalDir === 'next' ? 'prev' : 'next')
      : logicalDir;

    const mode = this.options.animation || 'curl';
    const dur = Math.max(240, Math.min(1600, this.options.flipDuration || 720));

    if (this.options.soundEnabled) {
      playPageFlipSound(this.options.hardcover || mode === 'hardcover' ? 'hardcover' : mode);
    }

    this.isFlipping = true;
    this.stage.classList.add('is-flipping');

    const finish = () => {
      this.flipLayer.innerHTML = '';
      this.spreadIndex = targetIdx;
      this._renderCurrentSpread();
      this.isFlipping = false;
      this.stage.classList.remove('is-flipping');
      this._emitState();
    };

    if (mode === 'slide') {
      this._runSlideTransition(fromSpread, toSpread, visualDir, dur, finish);
    } else if (mode === 'fade') {
      this._runFadeTransition(fromSpread, toSpread, dur, finish);
    } else if (this.effectiveMode === 'single' || fromSpread[2] || toSpread[2]) {
      // Smooth 3D card turn for single-page or solo cover opening/closing
      this._runSingleFlipTransition(fromSpread, toSpread, visualDir, mode, dur, finish);
    } else {
      // Full double-spread 3D leaf turn (curl / hardcover / accordion)
      this._runDoubleLeafTransition(fromSpread, toSpread, visualDir, mode, dur, finish);
    }
  }

  _runDoubleLeafTransition(fromSpread, toSpread, visualDir, mode, dur, onDone) {
    const [fromLeft, fromRight] = fromSpread;
    const [toLeft, toRight] = toSpread;

    // Immediately show the static base pages behind the flipping leaf
    const baseLeft = visualDir === 'next' ? fromLeft : toLeft;
    const baseRight = visualDir === 'next' ? toRight : fromRight;
    this._renderSpreadInto(this.spreadEl, [baseLeft, baseRight]);

    const frontPage = visualDir === 'next' ? fromRight : fromLeft;
    const backPage = visualDir === 'next' ? toLeft : toRight;

    const leaf = document.createElement('div');
    leaf.className = `flip-leaf dir-${visualDir}`;

    const frontFace = document.createElement('div');
    frontFace.className = 'flip-face flip-face-front';
    if (frontPage) {
      const img = document.createElement('img');
      img.src = frontPage.src;
      frontFace.appendChild(img);
    }
    const frontLight = document.createElement('div');
    frontLight.className = 'flip-face-lighting';
    frontFace.appendChild(frontLight);

    const backFace = document.createElement('div');
    backFace.className = 'flip-face flip-face-back';
    if (backPage) {
      const img = document.createElement('img');
      img.src = backPage.src;
      backFace.appendChild(img);
    }
    const backLight = document.createElement('div');
    backLight.className = 'flip-face-lighting';
    backFace.appendChild(backLight);

    leaf.append(frontFace, backFace);

    const castShadow = document.createElement('div');
    castShadow.className = `flip-cast-shadow ${visualDir === 'next' ? 'is-right' : 'is-left'}`;
    this.flipLayer.append(castShadow, leaf);

    const isHard = mode === 'hardcover' || this.options.hardcover;
    const isAccordion = mode === 'accordion';

    const startTime = performance.now();
    const ease = (t) => {
      if (isHard) return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      return 1 - Math.pow(1 - t, 3.1);
    };

    const tick = (now) => {
      const raw = Math.min(1, (now - startTime) / dur);
      const p = ease(raw);
      const angle = visualDir === 'next' ? -180 * p : 180 * p;
      const mid = Math.sin(p * Math.PI); // peaks at 90 degrees

      let extraTransform = '';
      if (isAccordion) {
        extraTransform = ` scale(${1 - mid * 0.14}) skewY(${(visualDir === 'next' ? -1 : 1) * mid * 6}deg)`;
      } else if (isHard) {
        extraTransform = ` translateZ(${mid * 26}px)`;
      } else {
        // Realistic curl subtle lift & micro-skew mimicking paper curve
        extraTransform = ` translateZ(${mid * 18}px) skewY(${(visualDir === 'next' ? -1 : 1) * mid * 2.2}deg)`;
      }

      leaf.style.transform = `rotateY(${angle}deg)${extraTransform}`;

      // Dynamic cylindrical lighting on turning leaf
      frontLight.style.background = `linear-gradient(${visualDir === 'next' ? '90deg' : '270deg'}, rgba(0,0,0,${mid * 0.18}) 0%, rgba(255,255,255,${mid * (isHard ? 0.16 : 0.22)}) 45%, rgba(0,0,0,${mid * 0.26}) 100%)`;
      backLight.style.background = `linear-gradient(${visualDir === 'next' ? '270deg' : '90deg'}, rgba(0,0,0,${mid * 0.15}) 0%, rgba(255,255,255,${mid * 0.18}) 50%, rgba(0,0,0,${mid * 0.22}) 100%)`;

      castShadow.style.opacity = String(mid * 0.9 * (this.options.shadowIntensity ?? 0.65));

      if (raw < 1) {
        requestAnimationFrame(tick);
      } else {
        onDone();
      }
    };

    requestAnimationFrame(tick);
  }

  _runSingleFlipTransition(fromSpread, toSpread, visualDir, mode, dur, onDone) {
    const outPage = fromSpread.find((p) => p && typeof p === 'object');
    const inPage = toSpread.find((p) => p && typeof p === 'object');

    this._renderSpreadInto(this.spreadEl, toSpread);

    const clone = document.createElement('div');
    clone.className = 'transition-clone';
    const isSoloMode = this.effectiveMode === 'double';
    clone.style.justifyContent = isSoloMode ? 'center' : 'stretch';

    const pageEl = this._createPageNode(
      outPage,
      isSoloMode ? 'book-page-solo' : 'book-page-single',
      true
    );
    clone.appendChild(pageEl);
    this.flipLayer.appendChild(clone);

    const anim = clone.animate(
      [
        {
          opacity: 1,
          transform: `translate3d(0, 0, 0) rotateY(0deg) scale(1)`,
        },
        {
          opacity: 0.92,
          transform: `translate3d(${visualDir === 'next' ? '-12%' : '12%'}, -1%, 0) rotateY(${visualDir === 'next' ? '-38deg' : '38deg'}) scale(0.96)`,
          offset: 0.48,
        },
        {
          opacity: 0,
          transform: `translate3d(${visualDir === 'next' ? '-32%' : '32%'}, 0, 0) rotateY(${visualDir === 'next' ? '-72deg' : '72deg'}) scale(0.92)`,
        },
      ],
      {
        duration: Math.max(300, Math.round(dur * 0.78)),
        easing: 'cubic-bezier(0.32, 0.08, 0.25, 1)',
        fill: 'forwards',
      }
    );

    anim.onfinish = onDone;
    // Preload next image smoothly just in case
    if (inPage?.src) {
      const i = new Image();
      i.src = inPage.src;
    }
  }

  _runSlideTransition(fromSpread, toSpread, visualDir, dur, onDone) {
    const outClone = document.createElement('div');
    outClone.className = 'transition-clone';
    this._renderSpreadInto(outClone, fromSpread);

    this._renderSpreadInto(this.spreadEl, toSpread);
    this.flipLayer.appendChild(outClone);

    const shift = visualDir === 'next' ? '-104%' : '104%';
    const inShift = visualDir === 'next' ? '14%' : '-14%';

    outClone.animate(
      [
        { transform: 'translate3d(0, 0, 0)', opacity: 1 },
        { transform: `translate3d(${shift}, 0, 0)`, opacity: 0.85 },
      ],
      { duration: Math.round(dur * 0.76), easing: 'cubic-bezier(0.25, 0.9, 0.3, 1)', fill: 'forwards' }
    ).onfinish = onDone;

    this.spreadEl.animate(
      [
        { transform: `translate3d(${inShift}, 0, 0) scale(0.97)`, opacity: 0.72 },
        { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
      ],
      { duration: Math.round(dur * 0.76), easing: 'cubic-bezier(0.25, 0.9, 0.3, 1)' }
    );
  }

  _runFadeTransition(fromSpread, toSpread, dur, onDone) {
    const outClone = document.createElement('div');
    outClone.className = 'transition-clone';
    this._renderSpreadInto(outClone, fromSpread);
    this.flipLayer.appendChild(outClone);

    this._renderSpreadInto(this.spreadEl, toSpread);

    outClone.animate(
      [
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(0.985) translateY(6px)' },
      ],
      { duration: Math.round(dur * 0.72), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
    ).onfinish = onDone;

    this.spreadEl.animate(
      [
        { opacity: 0.15, transform: 'scale(1.015) translateY(-4px)' },
        { opacity: 1, transform: 'scale(1) translateY(0)' },
      ],
      { duration: Math.round(dur * 0.72), easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  }

  /* ========================================================================
     Camera (Zoom & Pan)
     ======================================================================== */
  _clampPan() {
    const rect = this.container.getBoundingClientRect();
    const maxX = Math.max(0, (this.stage.offsetWidth * this.zoom - rect.width) / 2 + 120);
    const maxY = Math.max(0, (this.stage.offsetHeight * this.zoom - rect.height) / 2 + 120);
    this.panX = Math.max(-maxX, Math.min(maxX, this.panX));
    this.panY = Math.max(-maxY, Math.min(maxY, this.panY));
  }

  _applyCamera() {
    this.camera.style.transform = `translate3d(${Math.round(this.panX)}px, ${Math.round(this.panY)}px, 0) scale(${this.zoom})`;
  }

  _emitState() {
    this.onStateChange({
      spreadIndex: this.spreadIndex,
      spreadCount: this.spreads.length,
      currentPage: this.getCurrentPageNumber(),
      pageCount: this.pages.length,
      rangeLabel: this.getVisiblePageRangeLabel(),
      canPrev: this.spreadIndex > 0,
      canNext: this.spreadIndex < this.spreads.length - 1,
      zoom: this.zoom,
      effectiveMode: this.effectiveMode,
      isAutoFlipping: this.isAutoFlipping(),
    });
  }
}
