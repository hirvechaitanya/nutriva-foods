import fs from 'fs';
import path from 'path';
import type { FinishedProduct } from '../src/types/erp';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
export const PACKAGING_DIR = path.resolve(UPLOADS_DIR, 'packaging');

for (const dir of [UPLOADS_DIR, PACKAGING_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const ALLOWED_MIME_MAP: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSvg(svgText: string): string {
  return svgText
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

/**
 * Validates and persists the official NUTRIVA Foods logo supplied by the user.
 */
export function saveOfficialLogoFromDataUrl(dataUrl: string): { filename: string; publicUrl: string; dataUri: string } {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Invalid logo format. Please upload a PNG, JPG, WebP, or SVG image file.');
  }

  const mimeType = match[1].toLowerCase();
  const ext = ALLOWED_MIME_MAP[mimeType];
  if (!ext) {
    throw new Error('Unsupported image type. Allowed formats: PNG, JPG, WebP, SVG.');
  }

  let rawBuffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (rawBuffer.length === 0 || rawBuffer.length > 2 * 1024 * 1024) {
    throw new Error('Logo file size must be between 1 byte and 2 MB.');
  }

  if (mimeType === 'image/svg+xml') {
    const cleanSvg = sanitizeSvg(rawBuffer.toString('utf8'));
    rawBuffer = Buffer.from(cleanSvg, 'utf8');
  }

  const filename = `official-logo.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid target path.');
  }

  fs.writeFileSync(targetPath, rawBuffer);
  const cleanDataUri = `data:${mimeType};base64,${rawBuffer.toString('base64')}`;
  return {
    filename,
    publicUrl: `/api/media/logo/${filename}?v=${Date.now()}`,
    dataUri: cleanDataUri,
  };
}

const BUNDLED_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');

export function getOfficialLogoDataUri(officialLogoUrl: string | null): string | null {
  if (!officialLogoUrl) return null;
  const cleanUrlPath = officialLogoUrl.split('?')[0];
  const cleanName = path.basename(cleanUrlPath);

  let filePath: string;
  if (cleanUrlPath.startsWith('/assets/aistudio/')) {
    filePath = path.resolve(BUNDLED_ASSETS_DIR, cleanName);
    if (!filePath.startsWith(BUNDLED_ASSETS_DIR + path.sep) || !fs.existsSync(filePath)) {
      return null;
    }
  } else {
    filePath = path.resolve(UPLOADS_DIR, cleanName);
    if (!filePath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
      return null;
    }
  }

  const ext = path.extname(cleanName).slice(1).toLowerCase();
  const mime =
    ext === 'png'
      ? 'image/png'
      : ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : ext === 'webp'
          ? 'image/webp'
          : 'image/svg+xml';
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

interface FlavorTheme {
  primary: string;
  secondary: string;
  accent: string;
  packStyle: 'pouch' | 'box' | 'gusset' | 'kraft';
  badgeText: string;
}

function getPackagingTheme(product: FinishedProduct): FlavorTheme {
  const n = product.name.toLowerCase();
  if (product.category === 'Potato Chips') {
    if (n.includes('masala')) return { primary: '#991B1B', secondary: '#7F1D1D', accent: '#F59E0B', packStyle: 'pouch', badgeText: 'KETTLE CRISP · SPICED' };
    if (n.includes('cream')) return { primary: '#166534', secondary: '#14532D', accent: '#A7F3D0', packStyle: 'pouch', badgeText: 'SAVORY HERB & CREAM' };
    if (n.includes('tomato')) return { primary: '#B91C1C', secondary: '#991B1B', accent: '#FDE68A', packStyle: 'pouch', badgeText: 'SUN-RIPENED TANGY' };
    if (n.includes('peri')) return { primary: '#C2410C', secondary: '#9A3412', accent: '#FDE047', packStyle: 'pouch', badgeText: 'ZESTY PERI PERI' };
    return { primary: '#1E3A8A', secondary: '#172554', accent: '#FACC15', packStyle: 'pouch', badgeText: 'CLASSIC GOLDEN SALT' };
  }
  if (product.category === 'Biscuits and Cookies') {
    if (n.includes('chocolate')) return { primary: '#451A03', secondary: '#290F02', accent: '#F59E0B', packStyle: 'box', badgeText: 'DUTCH COCOA BAKED' };
    if (n.includes('butter')) return { primary: '#92400E', secondary: '#78350F', accent: '#FDE68A', packStyle: 'box', badgeText: 'CULTURED BUTTER RICH' };
    if (n.includes('vanilla')) return { primary: '#1D4ED8', secondary: '#1E3A8A', accent: '#FEF3C7', packStyle: 'box', badgeText: 'SMOOTH VANILLA CREME' };
    if (n.includes('coconut')) return { primary: '#0F766E', secondary: '#115E59', accent: '#CCFBF1', packStyle: 'box', badgeText: 'TOASTED COCONUT CRUNCH' };
    return { primary: '#B45309', secondary: '#92400E', accent: '#FEF08A', packStyle: 'box', badgeText: 'EVERYDAY ENERGY BAKE' };
  }
  if (product.category === 'Namkeen and Mixtures') {
    if (n.includes('bhujia')) return { primary: '#B45309', secondary: '#78350F', accent: '#FDE047', packStyle: 'gusset', badgeText: 'FINE SPICED BHUJIA' };
    if (n.includes('khatta')) return { primary: '#047857', secondary: '#065F46', accent: '#FCD34D', packStyle: 'gusset', badgeText: 'SWEET & TANGY MIX' };
    if (n.includes('spicy')) return { primary: '#991B1B', secondary: '#7F1D1D', accent: '#FB923C', packStyle: 'gusset', badgeText: 'BOLD CHILI MIXTURE' };
    if (n.includes('boondi')) return { primary: '#A16207', secondary: '#713F12', accent: '#FDE68A', packStyle: 'gusset', badgeText: 'CRISP MASALA PEARLS' };
    return { primary: '#C2410C', secondary: '#9A3412', accent: '#FED7AA', packStyle: 'gusset', badgeText: 'CLASSIC BESAN SEV' };
  }
  // Roasted Snacks
  if (n.includes('peri')) return { primary: '#9A3412', secondary: '#7C2D12', accent: '#FDE047', packStyle: 'kraft', badgeText: 'DRY ROASTED · PERI PERI' };
  if (n.includes('corn')) return { primary: '#A16207', secondary: '#713F12', accent: '#FEF08A', packStyle: 'kraft', badgeText: 'CRUNCHY ROASTED CORN' };
  if (n.includes('chana')) return { primary: '#3F6212', secondary: '#365314', accent: '#D9F99D', packStyle: 'kraft', badgeText: 'HIGH-PROTEIN ROASTED' };
  return { primary: '#78350F', secondary: '#451A03', accent: '#FDE68A', packStyle: 'kraft', badgeText: 'DRY ROASTED CRUNCH' };
}

/**
 * Generates an original, reusable commercial packaging artwork SVG embedding the EXACT uploaded
 * official NUTRIVA Foods company logo. Saved once to disk and reused across the ERP.
 */
export function generateAndSavePackagingAsset(
  product: FinishedProduct,
  officialLogoDataUri: string
): { filename: string; publicUrl: string } {
  const theme = getPackagingTheme(product);
  const safeId = product.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}-packaging.svg`;
  const targetPath = path.resolve(PACKAGING_DIR, filename);
  if (!targetPath.startsWith(PACKAGING_DIR + path.sep)) {
    throw new Error('Invalid packaging file path.');
  }

  const primarySkuSize = product.skus?.[0]?.packSizeLabel ?? '100g';
  const titleLines = product.name.length > 16
    ? [product.name.slice(0, product.name.lastIndexOf(' ')), product.name.slice(product.name.lastIndexOf(' ') + 1)]
    : [product.name, ''];

  const isBox = theme.packStyle === 'box';

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="720" viewBox="0 0 600 720" role="img" aria-label="NUTRIVA Foods ${escapeXml(product.name)} Packaging">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F8FAFC"/>
      <stop offset="100%" stop-color="#E2E8F0"/>
    </linearGradient>
    <linearGradient id="packBody" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${theme.primary}"/>
      <stop offset="55%" stop-color="${theme.secondary}"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="foilSheen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="rgba(255,255,255,0.18)"/>
      <stop offset="18%" stop-color="rgba(255,255,255,0.02)"/>
      <stop offset="78%" stop-color="rgba(255,255,255,0.00)"/>
      <stop offset="94%" stop-color="rgba(255,255,255,0.14)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.22)"/>
    </linearGradient>
    <filter id="dropShadow" x="-12%" y="-8%" width="124%" height="122%">
      <feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#0F172A" flood-opacity="0.22"/>
    </filter>
    <clipPath id="logoClip">
      <rect x="200" y="138" width="200" height="82" rx="10"/>
    </clipPath>
  </defs>

  <rect width="600" height="720" fill="url(#bgGrad)"/>
  <ellipse cx="300" cy="656" rx="175" ry="18" fill="#0F172A" opacity="0.14"/>

  <g filter="url(#dropShadow)">
    ${
      isBox
        ? `<rect x="112" y="72" width="376" height="568" rx="18" fill="url(#packBody)"/>
           <rect x="112" y="72" width="376" height="568" rx="18" fill="url(#foilSheen)"/>
           <rect x="112" y="72" width="376" height="32" rx="8" fill="#0F172A" opacity="0.24"/>`
        : `<path d="M132 76 L468 76 L486 604 Q486 640 448 640 L152 640 Q114 640 114 604 Z" fill="url(#packBody)"/>
           <path d="M132 76 L468 76 L486 604 Q486 640 448 640 L152 640 Q114 640 114 604 Z" fill="url(#foilSheen)"/>
           <rect x="132" y="76" width="336" height="28" fill="#0F172A" opacity="0.28"/>
           <line x1="132" y1="104" x2="468" y2="104" stroke="${theme.accent}" stroke-width="2" opacity="0.55"/>`
    }

    <!-- Clean official logo crest container -->
    <rect x="188" y="128" width="224" height="102" rx="14" fill="#FFFFFF" opacity="0.97"/>
    <image href="${officialLogoDataUri}" x="200" y="138" width="200" height="82" preserveAspectRatio="xMidYMid meet" clip-path="url(#logoClip)"/>

    <!-- Consistent NUTRIVA Foods band -->
    <rect x="160" y="252" width="280" height="28" rx="4" fill="${theme.accent}" opacity="0.18"/>
    <text x="300" y="271" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="11" font-weight="700" letter-spacing="2" fill="${theme.accent}">${escapeXml(theme.badgeText)}</text>

    <!-- Product Title -->
    <text x="300" y="336" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="34" font-weight="800" fill="#FFFFFF">${escapeXml(titleLines[0])}</text>
    ${
      titleLines[1]
        ? `<text x="300" y="376" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="34" font-weight="800" fill="${theme.accent}">${escapeXml(titleLines[1])}</text>`
        : ''
    }

    <!-- Decorative original geometric snack emblem -->
    <g transform="translate(300, 472)">
      <circle r="76" fill="#FFFFFF" opacity="0.09"/>
      <circle r="58" fill="${theme.accent}" opacity="0.22"/>
      <circle r="42" fill="#FFFFFF" opacity="0.92"/>
      <text y="-4" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="11" font-weight="700" fill="#0F172A" letter-spacing="1.2">${escapeXml(product.category.toUpperCase().slice(0, 14))}</text>
      <text y="16" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="14" font-weight="700" fill="${theme.primary}">${escapeXml(primarySkuSize)}</text>
    </g>

    <!-- FSSAI Veg Mark & Net Info Footer -->
    <rect x="150" y="574" width="18" height="18" rx="2" fill="#FFFFFF" stroke="#15803D" stroke-width="2"/>
    <circle cx="159" cy="583" r="5" fill="#15803D"/>
    <text x="178" y="587" font-family="DM Sans, Arial, sans-serif" font-size="11" font-weight="600" fill="#E2E8F0">100% Vegetarian · Pune, India</text>
    <text x="450" y="587" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600" fill="${theme.accent}">${escapeXml(product.productCode)}</text>
    <text x="300" y="616" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="10.5" fill="#CBD5E1" opacity="0.85">Fresh Quality. Reliable Production. · NUTRIVA Foods</text>
  </g>
</svg>`;

  fs.writeFileSync(targetPath, svg, 'utf8');
  return {
    filename,
    publicUrl: `/api/media/packaging/${filename}?v=${Date.now()}`,
  };
}
