/* ==========================================================================
   FolioPress — Themes, Presets, Defaults & URL Config Codec
   ========================================================================== */

export const DESK_THEMES = [
  {
    id: 'linen',
    name: 'Linen Studio',
    chrome: 'light',
    bg: '#EBE6DD',
    gradient: 'radial-gradient(ellipse at 50% 35%, #F6F2EB 0%, #E7E1D6 62%, #D7CFC2 100%)',
    grain: 0.032,
  },
  {
    id: 'walnut',
    name: 'Walnut Desk',
    chrome: 'dark',
    bg: '#231E1A',
    gradient: 'radial-gradient(ellipse at 50% 30%, #372E27 0%, #231D18 65%, #16120F 100%)',
    grain: 0.045,
  },
  {
    id: 'gallery',
    name: 'Gallery White',
    chrome: 'light',
    bg: '#F4F4F2',
    gradient: 'linear-gradient(180deg, #FAFAFA 0%, #ECECE8 100%)',
    grain: 0.015,
  },
  {
    id: 'slate',
    name: 'Blueprint Slate',
    chrome: 'dark',
    bg: '#1F2A33',
    gradient: 'radial-gradient(ellipse at 50% 30%, #2E3F4C 0%, #1F2A33 65%, #141C23 100%)',
    grain: 0.035,
  },
  {
    id: 'sage',
    name: 'Botanical Sage',
    chrome: 'light',
    bg: '#DCE2DB',
    gradient: 'radial-gradient(ellipse at 50% 35%, #E9EEE8 0%, #D4DDD3 65%, #C1CCC0 100%)',
    grain: 0.03,
  },
  {
    id: 'midnight',
    name: 'Midnight Ink',
    chrome: 'dark',
    bg: '#141416',
    gradient: 'radial-gradient(ellipse at 50% 28%, #242428 0%, #151518 68%, #0C0C0E 100%)',
    grain: 0.03,
  },
];

export const GRADIENT_PRESETS = [
  { id: 'none', name: 'Theme Default', css: '' },
  { id: 'sand-dusk', name: 'Warm Sand Dusk', css: 'linear-gradient(135deg, #F3ECE0 0%, #DFCFC0 100%)' },
  { id: 'mist-horizon', name: 'Mist Horizon', css: 'linear-gradient(160deg, #E8EEF1 0%, #CBD5DC 100%)' },
  { id: 'espresso-fade', name: 'Espresso Fade', css: 'linear-gradient(145deg, #3A3028 0%, #1B1612 100%)' },
  { id: 'moss-studio', name: 'Moss Studio', css: 'linear-gradient(145deg, #334038 0%, #1C241F 100%)' },
];

export const ACCENT_PRESETS = [
  { name: 'Terracotta', hex: '#B84A32' },
  { name: 'Forest', hex: '#2D5E4C' },
  { name: 'Cobalt Ink', hex: '#24527A' },
  { name: 'Ochre', hex: '#A66F20' },
  { name: 'Plum Wine', hex: '#7A3347' },
  { name: 'Graphite', hex: '#2E2D2A' },
];

export const ANIMATION_MODES = [
  {
    id: 'curl',
    title: 'Realistic Curl',
    desc: '3D bending leaf with dynamic light & fold shadow',
  },
  {
    id: 'hardcover',
    title: 'Hardcover Book',
    desc: 'Rigid board turn with spine hinge & cover sheen',
  },
  {
    id: 'slide',
    title: 'Smooth Slide',
    desc: 'Silky horizontal spread glide with depth parallax',
  },
  {
    id: 'fade',
    title: 'Soft Fade',
    desc: 'Editorial cross-dissolve with gentle lift settle',
  },
  {
    id: 'accordion',
    title: 'Accordion Fold',
    desc: 'Dramatic angled perspective panel flip',
  },
];

export const DEFAULT_SETTINGS = {
  title: 'Form & Light — Issue 04',
  author: 'FolioPress Studio',
  animation: 'curl',
  flipDuration: 720,
  hardcover: false,
  autoFlipInterval: 4,
  soundEnabled: false,
  spreadMode: 'auto', // 'auto' | 'double' | 'single'
  rtl: false,
  soloCover: true,
  showThickness: true,
  showSpine: true,
  showPaperTexture: true,
  minimalControls: false,
  themeId: 'linen',
  chromeMode: 'auto', // 'auto' | 'light' | 'dark'
  customBgColor: '',
  customGradient: '',
  customBgImage: '',
  accent: '#B84A32',
  shadowIntensity: 0.65,
  spineDepth: 0.7,
  pageRadius: 3,
  brandText: '',
  brandLogoDataUrl: '',
  allowDownloadInShare: true,
};

export function getThemeById(id) {
  return DESK_THEMES.find((t) => t.id === id) || DESK_THEMES[0];
}

export function isColorDark(hex) {
  if (!hex || typeof hex !== 'string') return false;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 135;
}

export function computeEffectiveChrome(settings) {
  if (settings.chromeMode === 'light' || settings.chromeMode === 'dark') {
    return settings.chromeMode;
  }
  if (settings.customBgColor) {
    return isColorDark(settings.customBgColor) ? 'dark' : 'light';
  }
  if (settings.customGradient === 'linear-gradient(145deg, #3A3028 0%, #1B1612 100%)' ||
      settings.customGradient === 'linear-gradient(145deg, #334038 0%, #1C241F 100%)') {
    return 'dark';
  }
  return getThemeById(settings.themeId).chrome;
}

export function applySettingsToDOM(settings) {
  const root = document.documentElement;
  const theme = getThemeById(settings.themeId);
  const chrome = computeEffectiveChrome(settings);

  root.setAttribute('data-chrome', chrome);
  root.style.setProperty('--accent', settings.accent || '#B84A32');
  root.style.setProperty('--accent-hover', darkenHex(settings.accent || '#B84A32', 14));
  root.style.setProperty('--shadow-intensity', String(settings.shadowIntensity));
  root.style.setProperty('--spine-depth', String(settings.spineDepth));
  root.style.setProperty('--page-radius', `${settings.pageRadius}px`);
  root.style.setProperty('--flip-duration', `${settings.flipDuration}ms`);
  root.style.setProperty('--paper-texture-opacity', settings.showPaperTexture ? '0.045' : '0');

  if (settings.customBgImage) {
    root.style.setProperty('--desk-bg', theme.bg);
    root.style.setProperty('--desk-gradient', `url("${settings.customBgImage}")`);
    root.style.setProperty('--desk-grain-opacity', '0');
  } else if (settings.customGradient) {
    root.style.setProperty('--desk-bg', theme.bg);
    root.style.setProperty('--desk-gradient', settings.customGradient);
    root.style.setProperty('--desk-grain-opacity', '0.025');
  } else if (settings.customBgColor) {
    root.style.setProperty('--desk-bg', settings.customBgColor);
    root.style.setProperty('--desk-gradient', 'none');
    root.style.setProperty('--desk-grain-opacity', '0.02');
  } else {
    root.style.setProperty('--desk-bg', theme.bg);
    root.style.setProperty('--desk-gradient', theme.gradient);
    root.style.setProperty('--desk-grain-opacity', String(theme.grain));
  }
}

export function darkenHex(hex, percent = 12) {
  const clean = (hex || '#B84A32').replace('#', '');
  if (clean.length !== 6) return '#9C3A25';
  const num = parseInt(clean, 16);
  const amt = Math.round(2.55 * percent);
  const r = Math.max(0, (num >> 16) - amt);
  const g = Math.max(0, ((num >> 8) & 0x00ff) - amt);
  const b = Math.max(0, (num & 0x0000ff) - amt);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/* Encode/decode shareable URL configuration (omitting bulky base64 images) */
export function encodeShareConfig(settings, extra = {}) {
  const compact = {
    t: settings.title,
    a: settings.animation,
    d: settings.flipDuration,
    hc: settings.hardcover ? 1 : 0,
    sm: settings.spreadMode,
    rtl: settings.rtl ? 1 : 0,
    sc: settings.soloCover ? 1 : 0,
    th: settings.showThickness ? 1 : 0,
    sp: settings.showSpine ? 1 : 0,
    pt: settings.showPaperTexture ? 1 : 0,
    mc: settings.minimalControls ? 1 : 0,
    tid: settings.themeId,
    cm: settings.chromeMode,
    bg: settings.customBgColor || '',
    ac: settings.accent,
    sh: settings.shadowIntensity,
    sd: settings.spineDepth,
    pr: settings.pageRadius,
    bt: settings.brandText || '',
    dl: settings.allowDownloadInShare ? 1 : 0,
    ...extra,
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeShareConfig(encoded) {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = padded.length % 4 ? '='.repeat(4 - (padded.length % 4)) : '';
    const bin = atob(padded + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const c = JSON.parse(new TextDecoder().decode(bytes));
    const settings = {
      title: typeof c.t === 'string' ? c.t : DEFAULT_SETTINGS.title,
      animation: ANIMATION_MODES.some((m) => m.id === c.a) ? c.a : DEFAULT_SETTINGS.animation,
      flipDuration: Number.isFinite(c.d) ? c.d : DEFAULT_SETTINGS.flipDuration,
      hardcover: Boolean(c.hc),
      spreadMode: ['auto', 'double', 'single'].includes(c.sm) ? c.sm : 'auto',
      rtl: Boolean(c.rtl),
      soloCover: c.sc !== 0,
      showThickness: c.th !== 0,
      showSpine: c.sp !== 0,
      showPaperTexture: c.pt !== 0,
      minimalControls: Boolean(c.mc),
      themeId: DESK_THEMES.some((t) => t.id === c.tid) ? c.tid : 'linen',
      chromeMode: ['auto', 'light', 'dark'].includes(c.cm) ? c.cm : 'auto',
      customBgColor: typeof c.bg === 'string' ? c.bg : '',
      accent: typeof c.ac === 'string' ? c.ac : '#B84A32',
      shadowIntensity: Number.isFinite(c.sh) ? c.sh : 0.65,
      spineDepth: Number.isFinite(c.sd) ? c.sd : 0.7,
      pageRadius: Number.isFinite(c.pr) ? c.pr : 3,
      brandText: typeof c.bt === 'string' ? c.bt : '',
      allowDownloadInShare: c.dl !== 0,
    };
    return {
      settings,
      sampleId: typeof c.s === 'string' ? c.s : null,
      pdfUrl: typeof c.p === 'string' ? c.p : null,
      startPage: Number.isFinite(c.pg) ? Math.max(1, c.pg) : 1,
    };
  } catch {
    return null;
  }
}
