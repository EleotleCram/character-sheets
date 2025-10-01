// Core image hydration + CID storage (no UI, no editor coupling)

// Keep per-session object URLs to avoid re-creating for the same CID
if (!window.__cidUrlMap) window.__cidUrlMap = new Map(); // hex -> { url, count }

// ----- IndexedDB helpers -----
function openDB() {
	const g = window;
	if (g.__eoteDbPromise) return g.__eoteDbPromise;
	const DB = g.__EOTE_DB_NAME || "eote-images";
	const STORE_NAME = g.__EOTE_STORE_NAME || "images";
	g.__eoteDbPromise = new Promise((resolve, reject) => {
		const req = indexedDB.open(DB, 1);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(STORE_NAME)) {
				const os = db.createObjectStore(STORE_NAME, { keyPath: "id" });
				os.createIndex("lastUsed", "lastUsed", { unique: false });
				os.createIndex("addedAt", "addedAt", { unique: false });
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
	return g.__eoteDbPromise;
}
function tx(mode = "readonly") {
	const STORE_NAME = window.__EOTE_STORE_NAME || "images";
	return openDB().then((db) => db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
}
export async function getAllImages() {
	const store = await tx("readonly");
	return new Promise((resolve, reject) => {
		const r = store.getAll();
		r.onsuccess = () => resolve(r.result || []);
		r.onerror = () => reject(r.error);
	});
}
export async function getImage(id) {
	const store = await tx("readonly");
	return new Promise((resolve, reject) => {
		const r = store.get(id);
		r.onsuccess = () => resolve(r.result || null);
		r.onerror = () => reject(r.error);
	});
}
export async function putImage(rec) {
	const store = await tx("readwrite");
	return new Promise((resolve, reject) => {
		const r = store.put(rec);
		r.onsuccess = () => resolve(true);
		r.onerror = () => reject(r.error);
	});
}
export async function deleteImage(id) {
	const store = await tx("readwrite");
	return new Promise((resolve, reject) => {
		const r = store.delete(id);
		r.onsuccess = () => resolve(true);
		r.onerror = () => reject(r.error);
	});
}
export async function touchLastUsed(id) {
	const rec = await getImage(id);
	if (!rec) return;
	rec.lastUsed = Date.now();
	await putImage(rec);
}

// ----- Utilities -----
export async function sha256HexOfBlob(blob) {
	const ab = await blob.arrayBuffer();
	const buf = await crypto.subtle.digest("SHA-256", ab);
	const bytes = new Uint8Array(buf);
	let hex = "";
	for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
	return { hex, bytesLen: ab.byteLength };
}
function blobToImage(blob) {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(blob);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			resolve(img);
		};
		img.onerror = (e) => {
			URL.revokeObjectURL(url);
			reject(e);
		};
		img.src = url;
	});
}
export async function makeThumb(blob) {
	const img = await blobToImage(blob);
	const w = img.naturalWidth || img.width;
	const h = img.naturalHeight || img.height;
	const max = 256;
	let tw = w,
		th = h;
	if (w >= h) {
		if (w > max) {
			tw = max;
			th = Math.round(h * (max / w));
		}
	} else {
		if (h > max) {
			th = max;
			tw = Math.round(w * (max / h));
		}
	}
	const c = document.createElement("canvas");
	c.width = Math.max(1, tw);
	c.height = Math.max(1, th);
	const ctx = c.getContext("2d");
	ctx.drawImage(img, 0, 0, c.width, c.height);
	const out = await new Promise((res) => c.toBlob(res, "image/png", 0.9));
	return { thumb: out, tw: c.width, th: c.height, w, h };
}
export function bytesToHuman(n) {
	if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
	if (n >= 1024) return (n / 1024).toFixed(1) + " KB";
	return n + " B";
}
export const SOFT_LIMIT_BYTES = 10 * 1024 * 1024; // 10 MB

// ----- Image hydration helpers -----
function parseImgMeta(metaStr) {
	const out = { widthMM: null, heightMM: null, fit: "contain" };
	const s = String(metaStr || "");
	const both = s.match(/(\d+(?:\.\d+)?)\s*mm\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm/i);
	if (both) {
		out.widthMM = parseFloat(both[1]);
		out.heightMM = parseFloat(both[2]);
	}
	const w = s.match(/\bwidth\s*=\s*(\d+(?:\.\d+)?)\s*mm\b/i);
	const h = s.match(/\bheight\s*=\s*(\d+(?:\.\d+)?)\s*mm\b/i);
	if (w) out.widthMM = parseFloat(w[1]);
	if (h) out.heightMM = parseFloat(h[1]);
	const f = s.match(/\bfit\s*=\s*(contain|cover|fill)\b/i);
	if (f) out.fit = f[1].toLowerCase();
	return out;
}
function setImgBoxStyles(img, dim, fit) {
	const parts = ["display:inline-block", "object-position:center", `object-fit:${fit || "contain"}`];
	if (dim.widthMM) parts.push(`width:${dim.widthMM}mm`);
	if (dim.heightMM) parts.push(`height:${dim.heightMM}mm`);
	if (!dim.widthMM && !dim.heightMM) parts.push("max-width:120mm");
	img.setAttribute("style", parts.join(";"));
}
function makeMissingCidBox(dim, hex) {
	const outer = document.createElement("span");
	outer.innerHTML = `
      <span style="display:inline-flex;align-items:center;justify-content:center;${
			dim.widthMM ? `width:${dim.widthMM}mm;` : ""
		}${
		dim.heightMM ? `height:${dim.heightMM}mm;` : ""
	}max-width:120mm;box-sizing:border-box;border:0.3mm solid #bbb;color:#777;font-size:90%;padding:2mm;gap:4mm;"><span style="opacity:.85">Not stored locally<br><small>cid:sha256-${hex}</small></span></span>
    `;
	return outer;
}
function makeErrorBox(dim, alt, href) {
	const outer = document.createElement("span");
	const link = href
		? `<div style="margin-top:2mm;"><a href="${href}" target="_blank" rel="noreferrer noopener" style="color:inherit;text-decoration:underline;opacity:.8;">${href}</a></div>`
		: "";
	outer.innerHTML = `
      <span style="display:inline-flex;align-items:center;justify-content:center;${
			dim.widthMM ? `width:${dim.widthMM}mm;` : ""
		}${
		dim.heightMM ? `height:${dim.heightMM}mm;` : ""
	}max-width:120mm;box-sizing:border-box;border:0.3mm solid #bb6666;color:#bb6666;font-size:90%;padding:2mm;text-align:center;">
        <span>Image failed to load<br><small>${(alt || "").replace(/</g, "&lt;")}</small></span>
      </span>${link}
    `;
	return outer;
}

// ----- CORS proxy helpers -----
const CORS_PROXY = "https://cors.eleotlecram.workers.dev";
function normalizeUpstream(url) {
	try {
		const u = new URL(url);
		if (u.hostname === "drive.google.com") {
			// Support both /file/d/<id>/... and ?id=<id>
			let id = null;
			const m1 = u.pathname.match(/\/d\/([^/]+)/);
			if (m1 && m1[1]) id = decodeURIComponent(m1[1]);
			if (!id) {
				const tryId = u.searchParams.get("id");
				if (tryId) id = tryId;
			}
			if (id) return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1600`;
		}
		return url;
	} catch (_) {
		return url;
	}
}
function viaCorsProxy(url) {
	return `${CORS_PROXY}?url=${encodeURIComponent(normalizeUpstream(url))}`;
}
export async function fetchBlobViaLink(url) {
	const res = await fetch(viaCorsProxy(url), { redirect: "follow", credentials: "omit", cache: "no-store" });
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const ct = res.headers.get("content-type") || "application/octet-stream";
	const b = await res.blob();
	return { blob: b, mime: ct };
}

// ----- CID linking helpers -----
function findOrigLinkForCid(hex) {
	try {
		// Prefer DOM <CidMap> (verbatim), fallback to editor text for legacy
		let src = "";
		try {
			const cidEl = document.querySelector("CharacterSheet CidMap");
			if (cidEl) src = (cidEl.textContent || "");
		} catch (_) {}
		if (!src) {
			const ta = document.getElementById("editorText");
			if (ta) src = String(ta.value || "");
		}
		const re = new RegExp(`^\\s*cid:sha256-${hex}\\s*:(https:\\/\\/[^\\s]+)\\s*$`, "gmi");
		let m;
		let url = null;
		while ((m = re.exec(src))) {
			url = m[1];
		}
		return url;
	} catch (_) {
		return null;
	}
}
export async function ensureCidFromLink(hex) {
	try {
		const link = findOrigLinkForCid(hex);
		if (!link) return null;
		const { blob, mime } = await fetchBlobViaLink(link);
		const { hex: got, bytesLen } = await sha256HexOfBlob(blob);
		if (got.toLowerCase() !== hex.toLowerCase()) {
			console.warn("[images] Link fetched but SHA-256 did not match cid:", link);
			return null;
		}
		const existing = await getImage(got);
		if (existing) return existing;
		const { thumb, tw, th, w, h } = await makeThumb(blob);
		const rec = { id: got, blob, mime, bytes: bytesLen, w, h, addedAt: Date.now(), lastUsed: 0, thumb, tw, th };
		await putImage(rec);
		return rec;
	} catch (e) {
		console.warn("[images] ensureCidFromLink failed:", e);
		return null;
	}
}
async function resolveCid(hex) {
	try {
		const rec = await getImage(hex);
		if (!rec) return null;
		let entry = window.__cidUrlMap.get(hex);
		if (!entry) {
			entry = { url: URL.createObjectURL(rec.blob), count: 0 };
			window.__cidUrlMap.set(hex, entry);
		}
		entry.count++;
		await touchLastUsed(hex);
		return entry.url;
	} catch (e) {
		console.warn("[images] cid resolve failed:", e);
		return null;
	}
}
async function resolveCidWithFallback(hex) {
	let url = null;
	try {
		const rec = await getImage(hex);
		if (!rec) {
			const filled = await ensureCidFromLink(hex);
			if (!filled) return null;
		}
		const rec2 = await getImage(hex);
		if (!rec2) return null;
		let entry = window.__cidUrlMap.get(hex);
		if (!entry) {
			entry = { url: URL.createObjectURL(rec2.blob), count: 0 };
			window.__cidUrlMap.set(hex, entry);
		}
		entry.count++;
		await touchLastUsed(hex);
		url = entry.url;
	} catch (e) {
		console.warn("[images] cid resolve fallback failed:", e);
		return null;
	}
	return url;
}

// ----- Public: hydrate images in a container -----
export function hydrateImages(container, { eager = false } = {}) {
	const phs = Array.from(container.querySelectorAll(".img-ph"));
	if (!phs.length) return;
	phs.forEach((ph) => {
		if (ph.__hydrating) return;
		ph.__hydrating = true;
		const src = (ph.getAttribute("data-src") || "").trim();
		const alt = ph.getAttribute("data-alt") || "";
		const meta = ph.getAttribute("data-meta") || "";
		const dim = parseImgMeta(meta);
		const fit = dim.fit || "contain";
		if (!src) {
			ph.replaceWith(makeErrorBox(dim, alt, null));
			return;
		}
		const mCid = src.match(/^cid:sha256-([0-9a-f]{64})$/i);
		if (mCid) {
			const hex = mCid[1].toLowerCase();
			(async () => {
				// Idempotent hydration: if a matching image node exists in the pool, reuse it.
				try {
					const pool = window.__imgPool instanceof Map ? window.__imgPool : null;
					if (pool && pool.has(hex)) {
						const pooled = pool.get(hex);
						// Ensure pooled node still has a valid src; if not, fall back to fresh resolve.
						if (pooled && pooled.tagName === "IMG" && pooled.src) {
							pooled.alt = alt;
							pooled.decoding = "async";
							pooled.loading = eager ? "eager" : "lazy";
							pooled.referrerPolicy = "no-referrer";
							setImgBoxStyles(pooled, dim, fit);
							pooled.setAttribute("data-cid", hex);
							ph.replaceWith(pooled);
							pool.delete(hex);
							return;
						}
					}
				} catch (_) {}
				const url = await resolveCid(hex);
				if (!url) {
					ph.replaceWith(makeMissingCidBox(dim, hex));
					return;
				}
				const img = new Image();
				img.alt = alt;
				img.decoding = "async";
				img.loading = eager ? "eager" : "lazy";
				img.referrerPolicy = "no-referrer";
				setImgBoxStyles(img, dim, fit);
				img.setAttribute("data-cid", hex);
				img.addEventListener("error", () => {
					img.replaceWith(makeErrorBox(dim, alt, null));
				});
				img.src = url;
				ph.replaceWith(img);
			})();
			return;
		}
		ph.replaceWith(makeErrorBox(dim, alt, null));
	});
}

// ----- CID map preload (from editor text) ----------------------------------
// Parse all "cid:sha256-<hex>:<https-url>" lines from editor text
export function parseCidMapEntries(textBlob) {
	const out = [];
	try {
		const re = /^\s*cid:sha256-([0-9a-f]{64})\s*:(https:\/\/\S+)\s*$/gim;
		let m;
		while ((m = re.exec(String(textBlob || "")))) {
			const hex = (m[1] || "").toLowerCase();
		 const url = m[2] || "";
			if (hex && url) out.push({ hex, url });
		}
	} catch (_) {}
	// dedupe by hex
	const seen = new Set();
	return out.filter((e) => e.hex && !seen.has(e.hex) && seen.add(e.hex));
}
// Ensure all cidmap CIDs exist locally (uses existing ensureCidFromLink/getImage)
export async function preloadCidmapFromText(editorText) {
	try {
		const entries = parseCidMapEntries(editorText);
		if (!entries.length) return;
		for (const { hex } of entries) {
			try {
				const have = await getImage(hex);
				if (!have) await ensureCidFromLink(hex);
			} catch (e) {
				console.warn("[cidmap] prefetch failed for", hex, e);
			}
		}
	} catch (e) {
		console.warn("[cidmap] preloadCidmapFromText failed:", e);
	}
}

