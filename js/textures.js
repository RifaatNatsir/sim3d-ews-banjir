/**
 * Procedural CanvasTexture generators for the EWS Banjir 3D diorama.
 * Zero external image assets — fast, crisp at high DPI, GitHub Pages ready.
 */
import * as THREE from 'three';

function makeCanvas(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return [canvas, canvas.getContext('2d')];
}

function seededRand(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function finishTexture(canvas, { repeatX = 1, repeatY = 1, color = true, anisotropy = 4 } = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeatX > 1 || repeatY > 1) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
    }
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
}

export function createGrassTexture() {
    const [canvas, ctx] = makeCanvas(512, 512);
    const rand = seededRand(101);
    ctx.fillStyle = '#5e7a43';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 160; i++) {
        const x = rand() * 512;
        const y = rand() * 512;
        const r = 14 + rand() * 44;
        const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
        const shade = rand() > 0.48 ? '118, 148, 76' : '64, 88, 43';
        grad.addColorStop(0, `rgba(${shade}, 0.24)`);
        grad.addColorStop(1, `rgba(${shade}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    for (let i = 0; i < 4200; i++) {
        const x = rand() * 512;
        const y = rand() * 512;
        const h = 3 + rand() * 7;
        const lean = (rand() - 0.5) * 4;
        const pick = rand();
        ctx.strokeStyle =
            pick > 0.85
                ? 'rgba(155, 166, 98, 0.45)'
                : pick > 0.45
                  ? 'rgba(104, 134, 68, 0.5)'
                  : 'rgba(54, 74, 34, 0.52)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + lean, y - h);
        ctx.stroke();
    }

    return finishTexture(canvas, { repeatX: 2, repeatY: 2 });
}

export function createEarthTexture() {
    const [canvas, ctx] = makeCanvas(1024, 256);
    const rand = seededRand(202);

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#5a4332');
    grad.addColorStop(0.28, '#4a3728');
    grad.addColorStop(0.68, '#3b2b1e');
    grad.addColorStop(1, '#2b1e15');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 256);

    for (let b = 0; b < 7; b++) {
        const y0 = 26 + b * 32;
        ctx.fillStyle = b % 2 === 0 ? 'rgba(92, 68, 48, 0.24)' : 'rgba(32, 21, 14, 0.25)';
        ctx.beginPath();
        ctx.moveTo(0, y0);
        for (let x = 0; x <= 1024; x += 64) {
            ctx.lineTo(x, y0 + Math.sin(x * 0.015 + b * 1.3) * 8 + (rand() - 0.5) * 4);
        }
        ctx.lineTo(1024, y0 + 18);
        ctx.lineTo(0, y0 + 18);
        ctx.closePath();
        ctx.fill();
    }

    for (let i = 0; i < 3600; i++) {
        const x = rand() * 1024;
        const y = rand() * 256;
        const r = 0.8 + rand() * 2.2;
        ctx.fillStyle =
            rand() > 0.62
                ? `rgba(116, 88, 66, ${0.14 + rand() * 0.2})`
                : `rgba(24, 16, 10, ${0.18 + rand() * 0.25})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    for (let i = 0; i < 42; i++) {
        const x = rand() * 1024;
        const y = 30 + rand() * 210;
        const rx = 4 + rand() * 10;
        const ry = 2.5 + rand() * 5;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 114, 98, 0.26)' : 'rgba(78, 66, 56, 0.28)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }

    return finishTexture(canvas);
}

export function createConcreteTexture(padWidth = 46, padDepth = 29, centerPadX = 15) {
    const [canvas, ctx] = makeCanvas(1024, 640);
    const rand = seededRand(303);

    ctx.fillStyle = '#d3d0ca';
    ctx.fillRect(0, 0, 1024, 640);

    for (let i = 0; i < 90; i++) {
        const x = rand() * 1024;
        const y = rand() * 640;
        const r = 24 + rand() * 80;
        const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
        const lum = rand() > 0.5 ? '224, 222, 217' : '188, 184, 178';
        grad.addColorStop(0, `rgba(${lum}, 0.24)`);
        grad.addColorStop(1, `rgba(${lum}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    for (let i = 0; i < 9000; i++) {
        const x = rand() * 1024;
        const y = rand() * 640;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(90,88,82,0.11)';
        ctx.fillRect(x, y, 1.5, 1.5);
    }

    ctx.strokeStyle = 'rgba(130, 127, 122, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(512, 0);
    ctx.lineTo(512, 640);
    ctx.stroke();

    const toUV = (wx, wz) => [
        ((wx - (centerPadX - padWidth / 2)) / padWidth) * 1024,
        ((wz + padDepth / 2) / padDepth) * 640,
    ];

    const drawAO = (wx, wz, rx, rz, alpha = 0.28) => {
        const [cx, cy] = toUV(wx, wz);
        const prx = (rx / padWidth) * 1024;
        const pry = (rz / padDepth) * 640;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, pry / prx);
        const grad = ctx.createRadialGradient(0, 0, prx * 0.12, 0, 0, prx);
        grad.addColorStop(0, `rgba(40, 40, 38, ${alpha})`);
        grad.addColorStop(1, 'rgba(40, 40, 38, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, prx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    };

    drawAO(0.5, 0, 4.2, 4.2, 0.34);
    drawAO(26.5, 0, 4.4, 4.4, 0.34);
    drawAO(34.5, -1.6, 3.0, 2.5, 0.24);
    drawAO(31.8, -0.5, 2.2, 1.8, 0.18);

    return finishTexture(canvas, { anisotropy: 8 });
}

export function createWaterNormalTexture() {
    const size = 256;
    const [canvas, ctx] = makeCanvas(size, size);
    const img = ctx.createImageData(size, size);
    const data = img.data;

    const hAt = (x, y) => {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        return (
            Math.sin(u * 3 + v * 2) * 0.35 +
            Math.cos(u * 2 - v * 4) * 0.28 +
            Math.sin(u * 6 + v * 5) * 0.16 +
            Math.cos(u * 8 - v * 3) * 0.1
        );
    };

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const dx = hAt((x + 1) % size, y) - hAt((x - 1 + size) % size, y);
            const dy = hAt(x, (y + 1) % size) - hAt(x, (y - 1 + size) % size);
            const nx = -dx * 2.2;
            const ny = -dy * 2.2;
            const nz = 1;
            const inv = 1 / Math.hypot(nx, ny, nz);
            const i = (y * size + x) * 4;
            data[i] = Math.round(((nx * inv) * 0.5 + 0.5) * 255);
            data[i + 1] = Math.round(((ny * inv) * 0.5 + 0.5) * 255);
            data[i + 2] = Math.round(((nz * inv) * 0.5 + 0.5) * 255);
            data[i + 3] = 255;
        }
    }
    ctx.putImageData(img, 0, 0);
    return finishTexture(canvas, { repeatX: 2, repeatY: 2, color: false });
}

export function createRiverRulerTexture(bottomY, topY, yMapFn) {
    const w = 360;
    const h = 512;
    const [canvas, ctx] = makeCanvas(w, h);
    ctx.clearRect(0, 0, w, h);

    const toPy = cm => {
        const wy = yMapFn(cm);
        return h - ((wy - bottomY) / (topY - bottomY)) * h;
    };

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillRect(0, 0, 26, h);

    const yBlind = toPy(20);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, Math.max(0, yBlind));
    ctx.clip();
    ctx.fillStyle = 'rgba(217, 56, 46, 0.14)';
    ctx.fillRect(0, 0, w, yBlind);
    ctx.strokeStyle = 'rgba(217, 56, 46, 0.34)';
    ctx.lineWidth = 4;
    for (let x = -h; x < w + h; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + yBlind, yBlind);
        ctx.stroke();
    }
    ctx.restore();

    for (let cm = 15; cm <= 90; cm += 5) {
        const py = toPy(cm);
        if (py < 6 || py > h - 6) continue;
        const isMajor = cm % 10 === 0;
        ctx.strokeStyle = isMajor ? 'rgba(24, 34, 48, 0.78)' : 'rgba(24, 34, 48, 0.42)';
        ctx.lineWidth = isMajor ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(2, py);
        ctx.lineTo(isMajor ? 24 : 15, py);
        ctx.stroke();
    }

    const drawBand = (cm, color, label) => {
        const py = toPy(cm);
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.font = '700 20px "JetBrains Mono", monospace';
        const metrics = ctx.measureText(label);
        const bw = metrics.width + 18;
        const bh = 28;
        const bx = 34;
        const by = Math.max(4, Math.min(h - bh - 4, py - bh / 2));

        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 6);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx + 9, by + bh / 2 + 1);
    };

    drawBand(20, '#b91c1c', '20 cm BLIND');
    drawBand(30, '#dc2626', '30 cm AWAS');
    drawBand(50, '#b45309', '50 cm SIAGA');

    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(24, 34, 48, 0.86)';
    for (const cm of [70, 90]) {
        const py = toPy(cm);
        ctx.fillText(`${cm} cm`, 34, Math.min(h - 12, py + 4));
    }

    return finishTexture(canvas, { anisotropy: 8 });
}

export function createJsnPcbTexture() {
    const [canvas, ctx] = makeCanvas(512, 320);
    ctx.fillStyle = '#0d5ca8';
    ctx.fillRect(0, 0, 512, 320);

    ctx.strokeStyle = '#1d73c7';
    ctx.lineWidth = 4;
    for (let i = 0; i < 14; i++) {
        const y = 30 + i * 20;
        ctx.beginPath();
        ctx.moveTo(28, y);
        ctx.lineTo(180 + (i % 3) * 40, y);
        ctx.lineTo(230 + (i % 3) * 40, y + (i % 2 === 0 ? 18 : -18));
        ctx.lineTo(470, y + (i % 2 === 0 ? 18 : -18));
        ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.82)';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 484, 292);

    for (const [x, y] of [
        [28, 28],
        [484, 28],
        [28, 292],
        [484, 292],
    ]) {
        ctx.fillStyle = '#d4b46c';
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#182230';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillText('JSN-SR04T', 34, 62);
    ctx.font = '600 17px "JetBrains Mono", monospace';
    ctx.fillText('V2.0  5V  TRIG  ECHO  GND', 155, 292);

    const rand = seededRand(404);
    for (let i = 0; i < 42; i++) {
        const px = 60 + rand() * 360;
        const py = 80 + rand() * 170;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(px, py, 8, 5);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(px + 8, py, 10, 5);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(px + 18, py, 8, 5);
    }

    return finishTexture(canvas);
}

export function createEsp32CamTexture() {
    const [canvas, ctx] = makeCanvas(256, 384);
    ctx.fillStyle = '#1b2026';
    ctx.fillRect(0, 0, 256, 384);

    ctx.strokeStyle = '#d6b46c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(36, 62);
    for (let i = 0; i < 6; i++) {
        const x = 36 + i * 32;
        ctx.lineTo(x, 22);
        ctx.lineTo(x + 16, 22);
        ctx.lineTo(x + 16, 56);
    }
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
        const y = 96 + i * 32;
        ctx.fillStyle = '#d9b974';
        ctx.beginPath();
        ctx.arc(20, y, 6, 0, Math.PI * 2);
        ctx.arc(236, y, 6, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('ESP32-CAM', 66, 356);

    return finishTexture(canvas);
}

export function createEsp32DevKitTexture() {
    const [canvas, ctx] = makeCanvas(256, 512);
    ctx.fillStyle = '#141a21';
    ctx.fillRect(0, 0, 256, 512);

    ctx.strokeStyle = '#d4b46c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(52, 74);
    for (let i = 0; i < 5; i++) {
        const x = 52 + i * 30;
        ctx.lineTo(x, 26);
        ctx.lineTo(x + 15, 26);
        ctx.lineTo(x + 15, 66);
    }
    ctx.stroke();

    for (let i = 0; i < 15; i++) {
        const y = 104 + i * 24;
        ctx.fillStyle = '#d9b974';
        ctx.fillRect(14, y - 4, 14, 8);
        ctx.fillRect(228, y - 4, 14, 8);
    }

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('ESP32', 94, 480);

    return finishTexture(canvas);
}

export function createBattery18650Texture() {
    const [canvas, ctx] = makeCanvas(256, 256);
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#5a94cc');
    grad.addColorStop(0.5, '#86bce8');
    grad.addColorStop(1, '#4c84bd');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(0, 18, 256, 8);

    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#0f2942';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('INR18650 3.7V', 0, -6);
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText('2600mAh  Li-Ion', 0, 18);
    ctx.restore();

    return finishTexture(canvas);
}

export function createPirPcbTexture() {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#1c7c44';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#289957';
    ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
        const p = 24 + i * 24;
        ctx.beginPath();
        ctx.moveTo(16, p);
        ctx.lineTo(110, p);
        ctx.lineTo(132, p + (i % 2 === 0 ? 14 : -14));
        ctx.lineTo(240, p + (i % 2 === 0 ? 14 : -14));
        ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, 236, 236);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText('HC-SR501', 20, 36);
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('RT', 22, 134);
    ctx.fillText('0001', 180, 212);
    ctx.fillText('VCC OUT GND', 72, 236);

    for (const [hx, hy] of [
        [24, 128],
        [232, 128],
    ]) {
        ctx.fillStyle = '#d4b46c';
        ctx.beginPath();
        ctx.arc(hx, hy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#182230';
        ctx.beginPath();
        ctx.arc(hx, hy, 5, 0, Math.PI * 2);
        ctx.fill();
    }

    const rand = seededRand(505);
    for (let i = 0; i < 24; i++) {
        const x = 44 + rand() * 150;
        const y = 52 + rand() * 130;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x, y, 6, 4);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x + 6, y, 8, 4);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x + 14, y, 6, 4);
    }

    return finishTexture(canvas);
}

export function createPirFresnelTexture() {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#f3f5f8';
    ctx.fillRect(0, 0, 256, 256);

    const rows = 6;
    const cols = 10;
    const cw = 256 / cols;
    const ch = 256 / rows;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const x0 = c * cw + (r % 2 === 0 ? 0 : cw * 0.5);
            const y0 = r * ch;
            const g = ctx.createRadialGradient(
                x0 + cw * 0.5,
                y0 + ch * 0.5,
                2,
                x0 + cw * 0.5,
                y0 + ch * 0.5,
                cw * 0.72
            );
            g.addColorStop(0, 'rgba(255,255,255,0.95)');
            g.addColorStop(0.7, 'rgba(218,226,236,0.68)');
            g.addColorStop(1, 'rgba(190,202,216,0.82)');
            ctx.fillStyle = g;
            ctx.fillRect(x0 - cw * 0.5, y0, cw, ch);
        }
    }
    return finishTexture(canvas, { repeatX: 2, repeatY: 1 });
}
