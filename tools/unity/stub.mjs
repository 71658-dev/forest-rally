// Just enough of a browser for the game's own code to build a stage in Node: nothing is drawn, only shapes and places are worked out.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) });
const pen = () => new Proxy({ getImageData: (x, y, w, h) => pixels(w, h), createImageData: pixels, measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() { } }), createRadialGradient: () => ({ addColorStop() { } }) }, { get: (o, k) => o[k] ?? (() => { }), set: () => true });
const canvas = () => ({ width: 4, height: 4, style: {}, getContext: () => pen(), addEventListener() { }, toDataURL: () => '' });
const el = () => ({ ...canvas(), style: {}, classList: { toggle() { }, add() { }, remove() { } }, setAttribute() { }, append() { }, textContent: '' });
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.document = { createElement: canvas, createElementNS: (_, n) => n === 'img' ? new Image() : canvas(), getElementById: el, querySelectorAll: () => [], addEventListener() { }, documentElement: el(), body: el() };
globalThis.OFF = {}; globalThis.requestAnimationFrame = () => 0; globalThis.matchMedia = () => ({ matches: false, addEventListener() { } });
globalThis.fetch = async u => { const r = new Response(await readFile(path.join(SRC, u))); r.blob = async () => ({ name: u }); return r; }; // a picture is only its name here
globalThis.Image = class { constructor() { this.on = {}; this.width = this.height = 4; } set src(u) { this.name = u; queueMicrotask(() => { this.onload?.(); this.on.load?.call(this); }); } get src() { return this.name; } addEventListener(n, f) { this.on[n] = f; } removeEventListener() { } };
globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() { } });
URL.createObjectURL = f => f.name; URL.revokeObjectURL = () => { };
