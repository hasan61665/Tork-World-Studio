import * as THREE from 'three';

// ============================================================
// Procedural texture library — zero external image assets.
// Everything is drawn once into canvases and cached.
// ============================================================

const cache = new Map();

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function canvas2d(w, h = w) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return { c, ctx: c.getContext('2d') };
}

function textureFromCanvas(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    else t.colorSpace = THREE.NoColorSpace;
    if (repeat) {
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
    }
    t.anisotropy = Math.min(aniso, 8);
    t.needsUpdate = true;
    return t;
}

export function tiled(tex, rx = 1, ry = 1) {
    const t = tex.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return t;
}

function cached(key, fn) {
    if (!cache.has(key)) cache.set(key, fn());
    return cache.get(key);
}

function hexToRgb(hex) {
    if (typeof hex === 'string') hex = parseInt(hex.replace('#', ''), 16);
    return { r: (hex >> 16) & 255, g: (hex >> 8) & 255, b: hex & 255 };
}

function shade(hex, amount) {
    const { r, g, b } = hexToRgb(hex);
    const f = v => Math.max(0, Math.min(255, Math.round(v + amount)));
    return `rgb(${f(r)},${f(g)},${f(b)})`;
}

// Build a tileable normal map from a source canvas' luminance.
function normalFromCanvas(src, strength = 1.6) {
    const w = src.width, h = src.height;
    const sctx = src.getContext('2d');
    const data = sctx.getImageData(0, 0, w, h).data;
    const { c, ctx } = canvas2d(w, h);
    const out = ctx.createImageData(w, h);
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
        lum[i] = (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255;
    }
    const at = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
            const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
            const len = Math.sqrt(dx * dx + dy * dy + 1);
            const i = (y * w + x) * 4;
            out.data[i] = ((dx / len) * 0.5 + 0.5) * 255;
            out.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
            out.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
            out.data[i + 3] = 255;
        }
    }
    ctx.putImageData(out, 0, 0);
    return c;
}

function addGrain(ctx, w, h, rng, amount = 2300, alpha = 0.05, size = 1.6) {
    for (let i = 0; i < amount; i++) {
        const v = Math.floor(rng() * 255);
        ctx.fillStyle = `rgba(${v},${v},${v},${alpha * rng()})`;
        const s = size * (0.4 + rng());
        ctx.fillRect(rng() * w, rng() * h, s, s);
    }
}

function stains(ctx, w, h, rng, count = 14, color = '0,0,0', alpha = 0.08) {
    for (let i = 0; i < count; i++) {
        const x = rng() * w, y = rng() * h;
        const r = 8 + rng() * 40;
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        g.addColorStop(0, `rgba(${color},${alpha})`);
        g.addColorStop(1, `rgba(${color},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
}

function streaks(ctx, w, h, rng, count = 20, color = '0,0,0', alpha = 0.06) {
    for (let i = 0; i < count; i++) {
        const x = rng() * w;
        const y = rng() * h * 0.4;
        const len = h * (0.2 + rng() * 0.6);
        const g = ctx.createLinearGradient(x, y, x, y + len);
        g.addColorStop(0, `rgba(${color},${alpha})`);
        g.addColorStop(1, `rgba(${color},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, 1 + rng() * 3, len);
    }
}

// ============================================================
// Facades — 2 bays × 2 floors per tile, tinted by material.color
// ============================================================

const FACADE_STYLES = ['glass', 'office', 'panel', 'brick', 'residential'];

function facadeCanvas(style, variant, seed) {
    const S = 256;
    const rng = mulberry32(seed + variant * 7919);
    const map = canvas2d(S, S);
    const em = canvas2d(S, S);
    const ro = canvas2d(S, S);
    const ctx = map.ctx, ectx = em.ctx, rctx = ro.ctx;

    // Base wall, authored near-neutral so material.color can tint it.
    ctx.fillStyle = style === 'brick' ? '#a89e93' : '#c8c6c2';
    ctx.fillRect(0, 0, S, S);

    // Roughness base (rough wall)
    rctx.fillStyle = '#d0d0d0';
    rctx.fillRect(0, 0, S, S);

    // Emissive base
    ectx.fillStyle = '#000';
    ectx.fillRect(0, 0, S, S);

    const cellW = S / 2, cellH = S / 2;

    if (style === 'brick') {
        const bw = 24, bh = 10;
        for (let row = 0; row < S / bh; row++) {
            for (let col = -1; col < S / bw + 1; col++) {
                const off = (row % 2) * bw * 0.5;
                const x = col * bw + off;
                const y = row * bh;
                const v = 150 + Math.floor(rng() * 38);
                ctx.fillStyle = `rgb(${v},${v - 18},${v - 30})`;
                ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
                rctx.fillStyle = `rgb(${205 + Math.floor(rng() * 20)},200,200)`;
                rctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
            }
        }
    } else if (style === 'panel') {
        // Precast panel seams
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 2;
        for (let i = 0; i <= 4; i++) {
            ctx.beginPath(); ctx.moveTo(i * S / 4, 0); ctx.lineTo(i * S / 4, S); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * S / 4); ctx.lineTo(S, i * S / 4); ctx.stroke();
        }
    } else if (style === 'glass') {
        // Curtain wall base
        ctx.fillStyle = '#4d5f6b';
        ctx.fillRect(0, 0, S, S);
        rctx.fillStyle = '#262626';
        rctx.fillRect(0, 0, S, S);
        // faint sky reflection gradient
        const g = ctx.createLinearGradient(0, 0, 0, S);
        g.addColorStop(0, 'rgba(180,215,235,0.55)');
        g.addColorStop(0.5, 'rgba(110,150,175,0.25)');
        g.addColorStop(1, 'rgba(30,45,60,0.5)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
    }

    if (style === 'office') {
        // Ribbon windows: glass band + concrete spandrel per floor
        for (let fy = 0; fy < 2; fy++) {
            const y = fy * cellH;
            const bandY = y + cellH * 0.26;
            const bandH = cellH * 0.5;
            ctx.fillStyle = '#384a58';
            ctx.fillRect(0, bandY, S, bandH);
            rctx.fillStyle = '#2c2c2c';
            rctx.fillRect(0, bandY, S, bandH);
            // reflection
            const g = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
            g.addColorStop(0, 'rgba(175,210,230,0.5)');
            g.addColorStop(1, 'rgba(25,38,50,0.55)');
            ctx.fillStyle = g;
            ctx.fillRect(0, bandY, S, bandH);
            // mullions
            ctx.fillStyle = 'rgba(35,38,42,0.95)';
            for (let x = 0; x <= S; x += cellW / 3) ctx.fillRect(x - 2, bandY, 4, bandH);
            // lit segments
            for (let x = 0; x < S; x += cellW / 3) {
                if (rng() < 0.38) {
                    const warm = rng() < 0.65;
                    ectx.fillStyle = warm ? 'rgba(255,205,130,0.95)' : 'rgba(205,228,255,0.9)';
                    ectx.fillRect(x + 4, bandY + 4, cellW / 3 - 8, bandH - 8);
                }
            }
            // spandrel shadow
            ctx.fillStyle = 'rgba(0,0,0,0.18)';
            ctx.fillRect(0, bandY + bandH, S, 3);
        }
    } else {
        // Punched windows: 2 bays × 2 floors
        for (let fy = 0; fy < 2; fy++) {
            for (let fx = 0; fx < 2; fx++) {
                const cx = fx * cellW + cellW / 2;
                const cy = fy * cellH + cellH / 2;
                const ww = style === 'glass' ? cellW * 0.74 : cellW * (style === 'residential' ? 0.34 : 0.42);
                const wh = style === 'glass' ? cellH * 0.78 : cellH * (style === 'residential' ? 0.36 : 0.46);
                const x = cx - ww / 2, y = cy - wh / 2;

                if (style === 'glass') {
                    ctx.fillStyle = 'rgba(22,30,38,0.9)';
                    ctx.fillRect(x - 3, y - 3, ww + 6, wh + 6);
                    const g = ctx.createLinearGradient(x, y, x, y + wh);
                    g.addColorStop(0, 'rgba(180,215,238,0.85)');
                    g.addColorStop(0.55, 'rgba(75,110,138,0.75)');
                    g.addColorStop(1, 'rgba(20,30,42,0.9)');
                    ctx.fillStyle = g;
                    ctx.fillRect(x, y, ww, wh);
                } else {
                    // recessed reveal
                    ctx.fillStyle = 'rgba(0,0,0,0.35)';
                    ctx.fillRect(x - 3, y - 3, ww + 6, wh + 6);
                    // frame
                    ctx.fillStyle = style === 'brick' ? '#d8d2c8' : '#e6e2da';
                    ctx.fillRect(x - 2, y - 2, ww + 4, wh + 4);
                    // glass
                    const g = ctx.createLinearGradient(x, y, x + ww, y + wh);
                    g.addColorStop(0, '#9fc4d4');
                    g.addColorStop(0.45, '#557584');
                    g.addColorStop(1, '#263b47');
                    ctx.fillStyle = g;
                    ctx.fillRect(x, y, ww, wh);
                    // mullion
                    ctx.fillStyle = 'rgba(240,238,232,0.9)';
                    ctx.fillRect(cx - 1.5, y, 3, wh);
                    ctx.fillRect(x, cy - 1.5, ww, 3);
                    // sill
                    ctx.fillStyle = 'rgba(235,232,224,0.95)';
                    ctx.fillRect(x - 5, y + wh + 2, ww + 10, 5);
                }

                rctx.fillStyle = '#2a2a2a';
                rctx.fillRect(x, y, ww, wh);

                // Lit interior, slightly inset
                if (rng() < (style === 'glass' ? 0.5 : 0.34)) {
                    const warm = rng() < 0.72;
                    const ig = ectx.createLinearGradient(x, y, x, y + wh);
                    if (warm) {
                        ig.addColorStop(0, 'rgba(255,222,160,0.95)');
                        ig.addColorStop(1, 'rgba(255,164,78,0.75)');
                    } else {
                        ig.addColorStop(0, 'rgba(220,238,255,0.95)');
                        ig.addColorStop(1, 'rgba(150,190,235,0.7)');
                    }
                    ectx.fillStyle = ig;
                    ectx.fillRect(x + 3, y + 3, ww - 6, wh - 6);
                    // silhouettes / curtain
                    if (rng() < 0.5) {
                        ectx.fillStyle = 'rgba(40,30,20,0.35)';
                        ectx.fillRect(x + 3, y + 3, (ww - 6) * (0.15 + rng() * 0.4), wh - 6);
                    }
                }
            }
        }

        if (style === 'residential') {
            // Balcony slab + railing at each floor line
            for (let fy = 0; fy < 2; fy++) {
                const y = fy * cellH + cellH * 0.82;
                ctx.fillStyle = 'rgba(235,232,226,0.9)';
                ctx.fillRect(0, y, S, 6);
                ctx.fillStyle = 'rgba(40,45,50,0.75)';
                for (let x = 8; x < S; x += 12) ctx.fillRect(x, y - 12, 2, 12);
            }
        }
    }

    // Grime: vertical streaks + ambient corner darkening
    streaks(ctx, S, S, rng, 14, '0,0,0', 0.05);
    stains(ctx, S, S, rng, 8, '0,0,0', 0.05);

    const edge = ctx.createLinearGradient(0, 0, 0, S);
    edge.addColorStop(0, 'rgba(0,0,0,0.10)');
    edge.addColorStop(0.15, 'rgba(0,0,0,0)');
    edge.addColorStop(0.85, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, S, S);

    addGrain(ctx, S, S, rng, 1600, 0.035, 1.2);

    return { map: map.c, emissive: em.c, roughness: ro.c };
}

export function getFacadeSet(style, variant = 0) {
    const key = `facade:${style}:${variant}`;
    return cached(key, () => {
        const { map, emissive, roughness } = facadeCanvas(style, variant, 1337 + variant * 31);
        return {
            map: textureFromCanvas(map),
            emissiveMap: textureFromCanvas(emissive),
            roughnessMap: textureFromCanvas(roughness, { srgb: false }),
            normalMap: textureFromCanvas(normalFromCanvas(map, 0.7)),
        };
    });
}

export function facadeStyleForHeight(height, rng) {
    if (height > 30) return rng() < 0.55 ? 'glass' : 'office';
    if (height > 16) {
        const r = rng();
        return r < 0.4 ? 'office' : r < 0.7 ? 'panel' : 'brick';
    }
    if (height > 8) {
        const r = rng();
        return r < 0.45 ? 'brick' : r < 0.75 ? 'panel' : 'residential';
    }
    return rng() < 0.5 ? 'residential' : 'brick';
}

// ============================================================
// Storefront — ground level shop band
// ============================================================

const SHOP_WORDS = ['CAFÉ', 'NOODLE', 'MARKET', 'BOOKS', 'RAMEN', 'FLORIST', 'BAKERY', 'RECORDS'];
const SHOP_COLORS = ['#ffb15c', '#ff5d8f', '#67e8f9', '#b6f36b', '#ffd166', '#c4a7ff'];

function storefrontCanvas(variant) {
    const W = 512, H = 128;
    const rng = mulberry32(9001 + variant * 131);
    const map = canvas2d(W, H);
    const em = canvas2d(W, H);
    const ctx = map.ctx, ectx = em.ctx;

    ctx.fillStyle = '#2b2b2f';
    ctx.fillRect(0, 0, W, H);
    ectx.fillStyle = '#000';
    ectx.fillRect(0, 0, W, H);

    // Sign fascia
    const word = SHOP_WORDS[(variant * 3 + 1) % SHOP_WORDS.length];
    const color = SHOP_COLORS[variant % SHOP_COLORS.length];
    ctx.fillStyle = '#17181c';
    ctx.fillRect(0, 0, W, 30);
    ctx.font = '700 19px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(word, W / 2, 16);
    ectx.font = '700 19px Inter, sans-serif';
    ectx.textAlign = 'center';
    ectx.textBaseline = 'middle';
    ectx.fillStyle = color;
    ectx.fillText(word, W / 2, 16);

    // Glass panes
    const panes = 5;
    for (let i = 0; i < panes; i++) {
        const x = 8 + i * (W - 16) / panes;
        const pw = (W - 16) / panes - 8;
        const g = ctx.createLinearGradient(x, 34, x, H);
        g.addColorStop(0, 'rgba(150,190,210,0.85)');
        g.addColorStop(0.6, 'rgba(45,62,74,0.9)');
        g.addColorStop(1, 'rgba(18,26,34,0.95)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 34, pw, H - 42);
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, 34, pw, H - 42);
        if (rng() < 0.75) {
            const warm = rng() < 0.6;
            ectx.fillStyle = warm ? 'rgba(255,196,110,0.62)' : 'rgba(180,225,255,0.5)';
            ectx.fillRect(x + 4, 40, pw - 8, H - 54);
        }
    }

    // Door
    ctx.fillStyle = '#1d2329';
    ctx.fillRect(W * 0.44, 42, W * 0.12, H - 42);
    ctx.strokeStyle = '#444';
    ctx.strokeRect(W * 0.44, 42, W * 0.12, H - 42);

    return { map: map.c, emissive: em.c };
}

export function getStorefrontSet(variant = 0) {
    return cached(`shop:${variant}`, () => {
        const { map, emissive } = storefrontCanvas(variant);
        return {
            map: textureFromCanvas(map),
            emissiveMap: textureFromCanvas(emissive),
        };
    });
}

// ============================================================
// Neon signs
// ============================================================

const SIGN_WORDS = ['HOTEL', 'RAMEN', 'NEON', 'ARCADE', '24H', 'BAR', 'SUSHI', 'CYBER', 'CLUB', 'DATA', 'SYNTH', 'LOFT', 'OPEN', 'KARAOKE'];
const SIGN_COLORS = ['#ff3d8b', '#33e6ff', '#ffe14d', '#8affc1', '#c18bff', '#ff7a45'];

export function getSignTexture(index) {
    return cached(`sign:${index}`, () => {
        const vertical = index % 3 === 0;
        const W = vertical ? 128 : 512;
        const H = vertical ? 512 : 128;
        const { c, ctx } = canvas2d(W, H);
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(8,9,14,0.92)';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, W - 8, H - 8);

        const word = SIGN_WORDS[index % SIGN_WORDS.length];
        const color = SIGN_COLORS[index % SIGN_COLORS.length];
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.fillStyle = color;
        ctx.strokeStyle = color;

        if (vertical) {
            ctx.font = '700 64px Orbitron, sans-serif';
            const chars = word.slice(0, 6).split('');
            chars.forEach((ch, i) => {
                ctx.fillText(ch, W / 2, 52 + i * 82);
            });
        } else {
            ctx.font = '700 78px Orbitron, sans-serif';
            ctx.fillText(word, W / 2, H / 2);
            ctx.lineWidth = 2;
            ctx.strokeText(word, W / 2, H / 2);
        }
        return textureFromCanvas(c);
    });
}

// ============================================================
// Wall and roof materials for houses
// ============================================================

function wallCanvas(kind, seed) {
    const S = 256;
    const rng = mulberry32(seed);
    const map = canvas2d(S, S);
    const { ctx } = map;

    if (kind === 'wood') {
        ctx.fillStyle = '#a88a68';
        ctx.fillRect(0, 0, S, S);
        const plankW = 32;
        for (let x = 0; x < S; x += plankW) {
            const v = 150 + Math.floor(rng() * 35);
            ctx.fillStyle = `rgb(${v},${v - 28},${v - 55})`;
            ctx.fillRect(x + 1, 0, plankW - 2, S);
            for (let i = 0; i < 26; i++) {
                ctx.strokeStyle = `rgba(70,45,25,${0.05 + rng() * 0.1})`;
                ctx.beginPath();
                const gx = x + 3 + rng() * (plankW - 6);
                ctx.moveTo(gx, 0);
                ctx.bezierCurveTo(gx + 4, S * 0.3, gx - 4, S * 0.7, gx + 2, S);
                ctx.stroke();
            }
            ctx.fillStyle = 'rgba(40,25,12,0.35)';
            ctx.fillRect(x, 0, 2, S);
        }
    } else if (kind === 'brick') {
        ctx.fillStyle = '#b6a99b';
        ctx.fillRect(0, 0, S, S);
        const bw = 34, bh = 14;
        for (let row = 0; row < S / bh; row++) {
            for (let col = -1; col < S / bw + 1; col++) {
                const off = (row % 2) * bw * 0.5;
                const x = col * bw + off;
                const y = row * bh;
                const v = 158 + Math.floor(rng() * 42);
                ctx.fillStyle = `rgb(${v},${v - 34},${v - 46})`;
                ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
            }
        }
    } else if (kind === 'stone') {
        ctx.fillStyle = '#b9b2a6';
        ctx.fillRect(0, 0, S, S);
        for (let row = 0; row < 8; row++) {
            let x = -rng() * 30;
            while (x < S) {
                const w = 28 + rng() * 40;
                const h = S / 8;
                const v = 150 + Math.floor(rng() * 40);
                ctx.fillStyle = `rgb(${v},${v - 5},${v - 14})`;
                ctx.fillRect(x + 1.5, row * h + 1.5, w - 3, h - 3);
                x += w;
            }
        }
    } else {
        // plaster / stucco
        ctx.fillStyle = '#d9d2c4';
        ctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 900; i++) {
            const v = 200 + Math.floor(rng() * 45);
            ctx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.25)`;
            ctx.beginPath();
            ctx.arc(rng() * S, rng() * S, 1 + rng() * 5, 0, Math.PI * 2);
            ctx.fill();
        }
        stains(ctx, S, S, rng, 9, '60,45,30', 0.08);
    }

    addGrain(ctx, S, S, rng, 2200, 0.04, 1.4);
    return map.c;
}

export function getWallMaterial(kind, colorHex, repeat = [2, 1.5]) {
    const set = cached(`wall:${kind}`, () => {
        const c = wallCanvas(kind, kind === 'wood' ? 21 : kind === 'brick' ? 37 : kind === 'stone' ? 53 : 71);
        return {
            map: textureFromCanvas(c),
            normalMap: textureFromCanvas(normalFromCanvas(c, 1.2)),
        };
    });
    const map = tiled(set.map, repeat[0], repeat[1]);
    const normalMap = tiled(set.normalMap, repeat[0], repeat[1]);
    return new THREE.MeshStandardMaterial({
        color: colorHex,
        map,
        normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughness: 0.86,
        metalness: 0.0,
        envMapIntensity: 0.35,
    });
}

function roofCanvas(kind, seed) {
    const S = 256;
    const rng = mulberry32(seed);
    const map = canvas2d(S, S);
    const { ctx } = map;
    ctx.fillStyle = '#8a8a8a';
    ctx.fillRect(0, 0, S, S);

    if (kind === 'metal') {
        ctx.fillStyle = '#7f8990';
        ctx.fillRect(0, 0, S, S);
        for (let x = 0; x < S; x += 24) {
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(x, 0, 3, S);
            ctx.fillStyle = 'rgba(0,0,0,0.25)';
            ctx.fillRect(x + 3, 0, 2, S);
        }
    } else if (kind === 'tile') {
        for (let row = 0; row < 8; row++) {
            for (let col = -1; col < 9; col++) {
                const off = (row % 2) * 16;
                const x = col * 32 + off;
                const y = row * 32;
                const v = 120 + Math.floor(rng() * 40);
                ctx.fillStyle = `rgb(${v},${v - 42},${v - 55})`;
                ctx.beginPath();
                ctx.moveTo(x + 2, y + 30);
                ctx.quadraticCurveTo(x + 16, y - 2, x + 30, y + 30);
                ctx.lineTo(x + 30, y + 32);
                ctx.lineTo(x + 2, y + 32);
                ctx.fill();
            }
        }
    } else if (kind === 'thatch') {
        ctx.fillStyle = '#9a8455';
        ctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 1400; i++) {
            const x = rng() * S, y = rng() * S;
            ctx.strokeStyle = `rgba(${70 + rng() * 60},${55 + rng() * 45},${25 + rng() * 30},0.4)`;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + (rng() - 0.5) * 6, y + 10 + rng() * 14);
            ctx.stroke();
        }
    } else {
        // shingles
        const rowH = 20;
        for (let row = 0; row < S / rowH; row++) {
            let x = -((row % 2) * 18);
            while (x < S) {
                const w = 32 + rng() * 8;
                const v = 105 + Math.floor(rng() * 32);
                ctx.fillStyle = `rgb(${v},${v - 14},${v - 20})`;
                ctx.fillRect(x + 1, row * rowH + 1, w - 2, rowH - 2);
                ctx.fillStyle = 'rgba(0,0,0,0.22)';
                ctx.fillRect(x + 1, row * rowH + rowH - 3, w - 2, 2);
                x += w;
            }
        }
    }
    addGrain(ctx, S, S, rng, 1800, 0.05, 1.3);
    return map.c;
}

export function getRoofMaterial(kind, colorHex, repeat = [3, 3]) {
    const set = cached(`roof:${kind}`, () => {
        const c = roofCanvas(kind, kind === 'tile' ? 11 : kind === 'metal' ? 23 : kind === 'thatch' ? 31 : 43);
        return {
            map: textureFromCanvas(c),
            normalMap: textureFromCanvas(normalFromCanvas(c, 1.4)),
        };
    });
    return new THREE.MeshStandardMaterial({
        color: colorHex,
        map: tiled(set.map, repeat[0], repeat[1]),
        normalMap: tiled(set.normalMap, repeat[0], repeat[1]),
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: kind === 'metal' ? 0.45 : 0.9,
        metalness: kind === 'metal' ? 0.45 : 0.02,
        envMapIntensity: 0.4,
    });
}

// ============================================================
// Window texture for houses (frame + glass + lit interior)
// ============================================================

export function getWindowSet(variant = 0) {
    return cached(`window:${variant}`, () => {
        const W = 128, H = 160;
        const { c, ctx } = canvas2d(W, H);
        const em = canvas2d(W, H);
        const ectx = em.ctx;
        const rng = mulberry32(500 + variant * 97);

        ectx.fillStyle = '#000';
        ectx.fillRect(0, 0, W, H);

        // outer frame
        ctx.fillStyle = '#e8e4da';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#2f3a42';
        ctx.fillRect(8, 8, W - 16, H - 16);

        // glass gradient
        const g = ctx.createLinearGradient(8, 8, W - 8, H - 8);
        g.addColorStop(0, '#a9c7d4');
        g.addColorStop(0.45, '#5e7c8b');
        g.addColorStop(1, '#263a46');
        ctx.fillStyle = g;
        ctx.fillRect(10, 10, W - 20, H - 20);

        // reflection streak
        ctx.fillStyle = 'rgba(220,240,250,0.22)';
        ctx.beginPath();
        ctx.moveTo(20, 12);
        ctx.lineTo(58, 12);
        ctx.lineTo(22, H - 14);
        ctx.lineTo(10, H - 14);
        ctx.closePath();
        ctx.fill();

        // mullions
        ctx.fillStyle = '#e8e4da';
        ctx.fillRect(W / 2 - 3, 8, 6, H - 16);
        ctx.fillRect(8, H / 2 - 3, W - 16, 6);

        // lit interior (emissive)
        const ig = ectx.createLinearGradient(10, 10, 10, H - 10);
        if (rng() < 0.72) {
            ig.addColorStop(0, 'rgba(255,216,150,0.95)');
            ig.addColorStop(1, 'rgba(255,158,74,0.7)');
        } else {
            ig.addColorStop(0, 'rgba(220,238,255,0.9)');
            ig.addColorStop(1, 'rgba(150,190,235,0.7)');
        }
        ectx.fillStyle = ig;
        ectx.fillRect(10, 10, W - 20, H - 20);
        // curtain silhouette
        if (rng() < 0.6) {
            ectx.fillStyle = 'rgba(30,22,15,0.35)';
            ectx.fillRect(10, 10, (W - 20) * (0.18 + rng() * 0.3), H - 20);
        }
        // mullion dark on emissive
        ectx.fillStyle = 'rgba(0,0,0,0.85)';
        ectx.fillRect(W / 2 - 3, 8, 6, H - 16);
        ectx.fillRect(8, H / 2 - 3, W - 16, 6);

        return {
            map: textureFromCanvas(c, { repeat: false }),
            emissiveMap: textureFromCanvas(em.c, { repeat: false }),
        };
    });
}

// ============================================================
// Ground: asphalt, sidewalk, concrete
// ============================================================

export function getAsphaltSet() {
    return cached('asphalt', () => {
        const S = 256;
        const rng = mulberry32(777);
        const { c, ctx } = canvas2d(S, S);
        ctx.fillStyle = '#3b3d42';
        ctx.fillRect(0, 0, S, S);

        for (let i = 0; i < 5200; i++) {
            const v = 40 + Math.floor(rng() * 70);
            ctx.fillStyle = `rgba(${v},${v},${v + 4},${0.25 + rng() * 0.5})`;
            const s = 0.7 + rng() * 2.2;
            ctx.fillRect(rng() * S, rng() * S, s, s);
        }
        // tar seams
        for (let i = 0; i < 4; i++) {
            ctx.strokeStyle = 'rgba(22,22,24,0.55)';
            ctx.lineWidth = 2 + rng() * 3;
            ctx.beginPath();
            let x = rng() * S, y = rng() * S;
            ctx.moveTo(x, y);
            for (let k = 0; k < 5; k++) {
                x += (rng() - 0.5) * 60;
                y += (rng() - 0.5) * 60;
                ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
        stains(ctx, S, S, rng, 6, '10,10,12', 0.18);
        return {
            map: textureFromCanvas(c),
            normalMap: textureFromCanvas(normalFromCanvas(c, 0.9)),
            roughnessMap: textureFromCanvas((() => {
                const { c: rc, ctx: rctx } = canvas2d(S, S);
                rctx.fillStyle = '#b8b8b8';
                rctx.fillRect(0, 0, S, S);
                for (let i = 0; i < 1200; i++) {
                    const v = 140 + Math.floor(rng() * 90);
                    rctx.fillStyle = `rgba(${v},${v},${v},0.5)`;
                    rctx.fillRect(rng() * S, rng() * S, 2, 2);
                }
                return rc;
            })(), { srgb: false }),
        };
    });
}

export function getSidewalkSet() {
    return cached('sidewalk', () => {
        const S = 256;
        const rng = mulberry32(313);
        const { c, ctx } = canvas2d(S, S);
        ctx.fillStyle = '#9a9994';
        ctx.fillRect(0, 0, S, S);
        const n = 4, cell = S / n;
        for (let y = 0; y < n; y++) {
            for (let x = 0; x < n; x++) {
                const v = 140 + Math.floor(rng() * 28);
                ctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
                ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
            }
        }
        ctx.strokeStyle = 'rgba(55,55,52,0.55)';
        ctx.lineWidth = 3;
        for (let i = 0; i <= n; i++) {
            ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, S); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(S, i * cell); ctx.stroke();
        }
        addGrain(ctx, S, S, rng, 2400, 0.05, 1.2);
        return {
            map: textureFromCanvas(c),
            normalMap: textureFromCanvas(normalFromCanvas(c, 1.1)),
        };
    });
}

export function getConcreteMaterial(colorHex = 0x8d8b86, repeat = [2, 2]) {
    const set = cached('concrete', () => {
        const S = 256;
        const rng = mulberry32(4242);
        const { c, ctx } = canvas2d(S, S);
        ctx.fillStyle = '#a4a29c';
        ctx.fillRect(0, 0, S, S);
        stains(ctx, S, S, rng, 12, '30,30,28', 0.08);
        addGrain(ctx, S, S, rng, 3000, 0.05, 1.2);
        return {
            map: textureFromCanvas(c),
            normalMap: textureFromCanvas(normalFromCanvas(c, 0.6)),
        };
    });
    return new THREE.MeshStandardMaterial({
        color: colorHex,
        map: tiled(set.map, repeat[0], repeat[1]),
        normalMap: tiled(set.normalMap, repeat[0], repeat[1]),
        roughness: 0.85,
        metalness: 0.02,
    });
}

// ============================================================
// Water normal map — tileable fbm normal
// ============================================================

export function getWaterNormalTexture() {
    return cached('waterNormal', () => {
        const S = 256;
        const rng = mulberry32(99);
        const h = new Float32Array(S * S);
        // tileable value noise, multiple octaves
        const octave = (freq, amp) => {
            const g = new Float32Array(freq * freq);
            for (let i = 0; i < g.length; i++) g[i] = rng();
            for (let y = 0; y < S; y++) {
                for (let x = 0; x < S; x++) {
                    const fx = x / S * freq, fy = y / S * freq;
                    const x0 = Math.floor(fx), y0 = Math.floor(fy);
                    const tx = fx - x0, ty = fy - y0;
                    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
                    const i00 = (y0 % freq) * freq + (x0 % freq);
                    const i10 = (y0 % freq) * freq + ((x0 + 1) % freq);
                    const i01 = ((y0 + 1) % freq) * freq + (x0 % freq);
                    const i11 = ((y0 + 1) % freq) * freq + ((x0 + 1) % freq);
                    const a = g[i00] * (1 - sx) + g[i10] * sx;
                    const b = g[i01] * (1 - sx) + g[i11] * sx;
                    h[y * S + x] += (a * (1 - sy) + b * sy) * amp;
                }
            }
        };
        octave(4, 0.5);
        octave(8, 0.3);
        octave(16, 0.15);

        const { c, ctx } = canvas2d(S, S);
        const img = ctx.createImageData(S, S);
        const at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
        for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
                const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2;
                const dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
                const len = Math.sqrt(dx * dx + dy * dy + 1);
                const i = (y * S + x) * 4;
                img.data[i] = ((dx / len) * 0.5 + 0.5) * 255;
                img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
                img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
                img.data[i + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);
        return textureFromCanvas(c, { srgb: false });
    });
}

// ============================================================
// Sprites: glow, ground light pool, clouds, moon
// ============================================================

export function getGlowTexture() {
    return cached('glow', () => {
        const S = 128;
        const { c, ctx } = canvas2d(S, S);
        const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.18, 'rgba(255,255,255,0.75)');
        g.addColorStop(0.45, 'rgba(255,255,255,0.22)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
        return textureFromCanvas(c, { repeat: false });
    });
}

export function getLightPoolTexture() {
    return cached('pool', () => {
        const S = 128;
        const { c, ctx } = canvas2d(S, S);
        const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
        g.addColorStop(0, 'rgba(255,228,170,0.75)');
        g.addColorStop(0.4, 'rgba(255,210,140,0.30)');
        g.addColorStop(0.75, 'rgba(255,200,120,0.07)');
        g.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
        return textureFromCanvas(c, { repeat: false });
    });
}

export function getCloudTexture(seed = 1) {
    return cached(`cloud:${seed}`, () => {
        const W = 256, H = 128;
        const rng = mulberry32(seed * 131);
        const { c, ctx } = canvas2d(W, H);
        ctx.clearRect(0, 0, W, H);
        const blobs = 16;
        for (let i = 0; i < blobs; i++) {
            const x = W * 0.15 + rng() * W * 0.7;
            const y = H * 0.35 + rng() * H * 0.36;
            const r = 14 + rng() * 34;
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, 'rgba(255,255,255,0.55)');
            g.addColorStop(0.6, 'rgba(255,255,255,0.24)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        }
        return textureFromCanvas(c, { repeat: false });
    });
}

export function getSunTexture() {
    return cached('sun', () => {
        const S = 256;
        const { c, ctx } = canvas2d(S, S);
        const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
        g.addColorStop(0, 'rgba(255,250,235,1)');
        g.addColorStop(0.12, 'rgba(255,240,200,0.95)');
        g.addColorStop(0.28, 'rgba(255,210,140,0.45)');
        g.addColorStop(0.6, 'rgba(255,180,100,0.10)');
        g.addColorStop(1, 'rgba(255,160,80,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
        return textureFromCanvas(c, { repeat: false });
    });
}

export function getMoonTexture() {
    return cached('moon', () => {
        const S = 128;
        const { c, ctx } = canvas2d(S, S);
        ctx.clearRect(0, 0, S, S);
        const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.12, S / 2, S / 2, S * 0.5);
        g.addColorStop(0, 'rgba(240,244,255,1)');
        g.addColorStop(0.22, 'rgba(225,232,248,0.95)');
        g.addColorStop(0.3, 'rgba(200,215,240,0.25)');
        g.addColorStop(1, 'rgba(160,180,220,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
        return textureFromCanvas(c, { repeat: false });
    });
}

export function getPuddleTexture() {
    return cached('puddle', () => {
        const S = 256;
        const rng = mulberry32(17);
        const { c, ctx } = canvas2d(S, S);
        ctx.clearRect(0, 0, S, S);
        for (let i = 0; i < 8; i++) {
            const x = S * 0.25 + rng() * S * 0.5;
            const y = S * 0.3 + rng() * S * 0.4;
            const rx = 30 + rng() * 70;
            const ry = 14 + rng() * 32;
            const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
            g.addColorStop(0, 'rgba(255,255,255,0.9)');
            g.addColorStop(0.55, 'rgba(255,255,255,0.45)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(1, ry / rx);
            ctx.translate(-x, -y);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, rx, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        return textureFromCanvas(c, { repeat: false });
    });
}

export function getGroundDetailNormal() {
    return cached('groundDetail', () => {
        const S = 128;
        const rng = mulberry32(808);
        const h = new Float32Array(S * S);
        const octave = (freq, amp) => {
            const g = new Float32Array(freq * freq);
            for (let i = 0; i < g.length; i++) g[i] = rng();
            for (let y = 0; y < S; y++) {
                for (let x = 0; x < S; x++) {
                    const fx = x / S * freq, fy = y / S * freq;
                    const x0 = Math.floor(fx), y0 = Math.floor(fy);
                    const tx = fx - x0, ty = fy - y0;
                    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
                    const i00 = (y0 % freq) * freq + (x0 % freq);
                    const i10 = (y0 % freq) * freq + ((x0 + 1) % freq);
                    const i01 = ((y0 + 1) % freq) * freq + (x0 % freq);
                    const i11 = ((y0 + 1) % freq) * freq + ((x0 + 1) % freq);
                    const a = g[i00] * (1 - sx) + g[i10] * sx;
                    const b = g[i01] * (1 - sx) + g[i11] * sx;
                    h[y * S + x] += (a * (1 - sy) + b * sy) * amp;
                }
            }
        };
        octave(8, 0.6);
        octave(16, 0.28);
        octave(32, 0.12);
        const { c, ctx } = canvas2d(S, S);
        const img = ctx.createImageData(S, S);
        const at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
        for (let y = 0; y < S; y++) {
            for (let x = 0; x < S; x++) {
                const dx = (at(x + 1, y) - at(x - 1, y)) * 3.2;
                const dy = (at(x, y + 1) - at(x, y - 1)) * 3.2;
                const len = Math.sqrt(dx * dx + dy * dy + 1);
                const i = (y * S + x) * 4;
                img.data[i] = ((dx / len) * 0.5 + 0.5) * 255;
                img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
                img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
                img.data[i + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);
        return textureFromCanvas(c, { srgb: false });
    });
}

export function getTextSignTexture(text, color = '#ff6b5c') {
    return cached(`label:${text}:${color}`, () => {
        const W = 512, H = 128;
        const { c, ctx } = canvas2d(W, H);
        ctx.fillStyle = 'rgba(10,11,15,0.94)';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 4;
        ctx.strokeRect(3, 3, W - 6, H - 6);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 72px Orbitron, sans-serif';
        ctx.shadowColor = color;
        ctx.shadowBlur = 22;
        ctx.fillStyle = color;
        ctx.fillText(text, W / 2, H / 2 + 3);
        return textureFromCanvas(c);
    });
}
