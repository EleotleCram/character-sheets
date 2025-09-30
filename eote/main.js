import { simulatePagination } from "./pagination.js";
import { makeD12, makeD8, diceFromText } from "./dice.js";
import { caseOfSection, xmlToCustomMarkdown, customMarkdownToXml } from "./custom-syntax.js";
import { renderDerived, renderHeader, renderCharacteristics,
	renderGear, renderWeapons, renderSkills, renderCritical, renderExperience, renderAppearance, renderBackstory, renderPersonality, renderCreed, renderObligations, renderMotivations, renderNotes } from "./render-other-sections.js";
import { renderMarkdownSection, hydrateInlineDice } from "./render-markdown-section.js";
import { renderAllSkillsNarrow } from "./inlay.js";
import {
	hydrateImages,
	getAllImages, getImage, putImage, deleteImage,
	sha256HexOfBlob, makeThumb, bytesToHuman,
	SOFT_LIMIT_BYTES, fetchBlobViaLink, ensureCidFromLink,
	preloadCidmapFromText,
	touchLastUsed
} from "./images-core.js";
import { ensureTalentDeltas } from "./derived-deltas.js";
import { md2html } from "./markdown.js";
import {
	toBase64UrlUtf8, fromBase64UrlUtf8, bytesToBase64Url, base64UrlToBytes, compressionAvailable, deflateToBase64Url, inflateFromBase64Url
} from "./hash.js";
import { currentEditorSectionName, scrollRenderedSectionIntoView } from "./caret-sync.js";
import { pill, mkCard } from "./ui.js";
import { sectionLines } from "./section-lines.js";
import { __decodeCurrentHash, updateHashFromEditor, tryLoadFromHashIntoEditor } from "./url-hash.js";

const $ = (sel) => document.querySelector(sel);
const text = (el) => (el ? el.textContent.trim() : "");

// helper to safely parse ints
const num = (s, d = 0) => {
	const n = parseInt((s ?? "").toString().trim(), 10);
	return Number.isFinite(n) ? n : d;
};

// Preserve newlines — don't trim!
function rawText(el) {
	return el ? el.textContent.replace(/\r/g, "") : "";
}

// ===== Hidden Meta (kept out of the editor) ================================
// In-memory CidMap; never shown in the editor. Serialized into the hash string.
window.__metaCidMap = window.__metaCidMap || []; // [{hex, url}]

function parseCidMapEntries(textBlob) {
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
function stripNonEditorSections(text) {
	try {
		const lines = String(text || "").replace(/\r/g, "").split("\n");
		const out = [];
		let skipping = false;
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			const h = line.match(/^#\s+(_)?([A-Za-z][A-Za-z0-9_-]*)\s*$/);
			if (h) {
				const nameU = (h[2] || "").toUpperCase();
				if (nameU === "CIDMAP" || nameU === "META") {
					skipping = true;
					continue;
				}
				skipping = false;
				out.push(line);
				continue;
			}
			if (skipping) continue;
			out.push(line);
		}
		while (out.length && out[out.length - 1].trim() === "") out.pop();
		return out.join("\n") + (out.length ? "\n" : "");
	} catch (_) { return text || ""; }
}
function buildHashTextFromEditorAndMeta() {
	const base = stripNonEditorSections(ta.value || "");
	const meta = (window.__metaCidMap || []).map(({ hex, url }) => `cid:sha256-${hex}:${url}`);
	return meta.length ? `${base}\n# _CidMap\n${meta.join("\n")}\n` : base;
}

// Proactively cache images referenced in the hidden CidMap (so they exist in IDB
// before first render / during loader animation). Does not rely on editor text.
async function preloadFromMetaCidMap(entries) {
	try {
		const list = Array.isArray(entries) ? entries : [];
		if (!list.length) return;
		for (const { hex, url } of list) {
			try {
				if (!hex || !url) continue;
				const have = await getImage(hex);
				if (have) continue;
				const { blob, mime } = await fetchBlobViaLink(url);
				const { hex: got, bytesLen } = await sha256HexOfBlob(blob);
				if ((got || "").toLowerCase() !== (hex || "").toLowerCase()) {
					console.warn("[cidmap] SHA-256 mismatch; skipping", { expected: hex, got });
					continue;
				}
				const { thumb, tw, th, w, h } = await makeThumb(blob);
				const rec = { id: got, blob, mime, bytes: bytesLen, w, h, addedAt: Date.now(), lastUsed: 0, thumb, tw, th };
				await putImage(rec);
			} catch (e) {
				console.warn("[cidmap] prefetch failed for", hex, e);
			}
		}
	} catch (e) { console.warn("[cidmap] preloadFromMetaCidMap failed:", e); }
}

const app = document.getElementById("app");

// --- RENDERERS -------------------------------------------------------------

// --- DISPATCH BY SOURCE ORDER (factored into a function) -------------------
function renderFromRoot(root) {
	// Clear previous render
	app.innerHTML = "";

	// Render in the exact source order
	const renderers = {
		HEADER: (el) => renderHeader(el, { hydrateImages }),
		CHARACTERISTICS: renderCharacteristics,
		DERIVED: renderDerived,
		SKILLS: renderSkills,
		GEAR: renderGear,
		WEAPONS: renderWeapons,
		BACKSTORY: renderBackstory,
		PERSONALITY: renderPersonality,
		CREED: renderCreed,
		OBLIGATIONS: renderObligations,
		MOTIVATIONS: renderMotivations,
		CRITICAL: renderCritical,
		EXPERIENCE: renderExperience,
		APPEARANCE: renderAppearance,
		NOTES: renderNotes,
	};

	[...root.children].forEach((node) => {
		const fn = renderers[node.tagName];
		if (fn) fn(node);
	});

	// --- Narrow "All Skills" card (extracted) ---
	renderAllSkillsNarrow(app);

	// Remove the source node to keep DOM clean (render relies on it during this pass)
	root.remove();
	// After the full content is in #app, paginate visually (screen only)
	simulatePagination();
	// Revoke old blob URLs (from pre-render snapshot)
	if (window.__oldCidUrlMapForCleanup) {
		try {
			for (const [, entry] of window.__oldCidUrlMapForCleanup.entries()) {
				try {
					URL.revokeObjectURL(entry.url);
				} catch (_) {}
			}
		} finally {
			window.__oldCidUrlMapForCleanup = null;
		}
	}
}

// ===== Initial boot: capture source → render once =====
const initialRoot = document.querySelector("CharacterSheet");
const initialInner = initialRoot ? initialRoot.innerHTML : "";
if (initialRoot) ensureTalentDeltas(initialRoot);
// Prepare blob URL lifecycle (first render)
window.__oldCidUrlMapForCleanup = window.__cidUrlMap ? new Map(window.__cidUrlMap) : null;
window.__cidUrlMap = new Map();

// --- Screen-only pagination (packs cards into fixed-height "paper" pages) --

// ===== Editor caret → section detection & scroll ===========================
// Gate scroll sync until user interacts / explicit events.
let __allowCaretSync = false;
function syncScrollToCaret() {
	if (!__allowCaretSync) return;
	if (!ta) return;
	const name = currentEditorSectionName(ta.value, ta.selectionStart || 0);
	if (name) scrollRenderedSectionIntoView(name);
}
function setEditorCaretToStart() {
	try {
		ta.setSelectionRange(0, 0);
		ta.scrollTop = 0;
	} catch (_) {}
}

window.printDecodedHash = async function () {
	try {
		const txt = await __decodeCurrentHash();
		if (txt == null) {
			console.log("[hash] Decoded text: <none or unsupported compression>");
		} else {
			console.log("----- Decoded #hash begin -----\n" + txt + "\n----- Decoded #hash end -----");
		}
	} catch (e) {
		console.warn("[hash] printDecodedHash failed:", e);
	}
};

// Parse editor → XML → render; on success, update the hash.
function doRenderFromEditor() {
	let xmlInner = "";
	try {
		xmlInner = customMarkdownToXml(ta.value);
	} catch (e) {
		console.warn("[render] Editor parse failed; not updating view/hash:", e);
		return false;
	}
	try {
		const root = document.createElement("CharacterSheet");
		root.innerHTML = xmlInner;
		ensureTalentDeltas(root); // keep deltas in sync with user edits before we render
		// Append temporarily so all existing code that queries document still works
		// (it will be removed by renderFromRoot)
		document.body.appendChild(root);
		// Prep URL cleanup: snapshot current and reset for this render
		window.__oldCidUrlMapForCleanup = window.__cidUrlMap ? new Map(window.__cidUrlMap) : null;
		window.__cidUrlMap = new Map();
		renderFromRoot(root);
		// Only on successful render do we persist to hash (editor + hidden meta)
		updateHashFromEditor(buildHashTextFromEditorAndMeta());
		// Sync preview scroll only when user explicitly navigated (not while typing)
		try {
			if (window.__wantsSync) {
				syncScrollToCaret();
			}
		} finally {
			window.__wantsSync = false;
		}
		return true;
	} catch (e) {
		console.warn("[render] Rendering failed; not updating hash:", e);
		return false;
	}
}

// ===== Editor wiring =====
const tab = document.getElementById("editorTab");
const panel = document.getElementById("editorPanel");
window.__wantsSync = false; // navigation-intent flag (true only for non-edit navigation)
const wrap = document.querySelector(".wrap");
const newBtn = document.getElementById("newTab");
const helpBtn = document.getElementById("helpTab");
const printBtn = document.getElementById("printTab");
const imagesBtn = document.getElementById("imagesTab");
const ta = document.getElementById("editorText");
const helpPane = document.getElementById("helpContent");

// Stack side tabs vertically: Edit → New → Help (no gaps), responsive to size/font
function positionSideTabs() {
	try {
		const all = [tab, newBtn, imagesBtn, helpBtn, printBtn].filter(Boolean);
		if (!all.length) return;
		const baseTop = tab.offsetTop || 0;
		const left = getComputedStyle(tab).left;
		let top = baseTop;
		for (let i = 1; i < all.length; i++) {
			const prev = all[i - 1];
			const prevH = prev.getBoundingClientRect().height || 0;
			top += prevH;
			all[i].style.top = top + "px";
			all[i].style.left = left;
		}
	} catch (_) {}
}
positionSideTabs();
window.addEventListener("resize", positionSideTabs);
if (document.fonts && document.fonts.ready) {
	document.fonts.ready.then(positionSideTabs);
}
// Seed textarea with the custom fenced markdown, translated from current XML
try {
	ta.value = xmlToCustomMarkdown(initialRoot);
} catch (e) {
	ta.value = "";
}
// Place caret at start to avoid initial "scroll to last section".
setEditorCaretToStart();

// ---- One-frame px snap → animate to vw; reverse on close ----
const PANEL_SHIFT_VW = 52.25;
let onWrapTransitionEnd = null;

function uiZoom() {
	const raw = getComputedStyle(document.documentElement).getPropertyValue("--ui-zoom").trim();
	const n = parseFloat(raw);
	return Number.isFinite(n) && n > 0 ? n : 1;
}
function visualRightGapPx() {
	const r = wrap.getBoundingClientRect();
	return Math.max(0, Math.round(window.innerWidth - r.right));
}
function snapshotAutoRightMarginPx() {
	const m = getComputedStyle(wrap).marginRight; // often returns used px even when 'auto'
	return parseFloat(m) || 0;
}
function nextFrame(fn) {
	requestAnimationFrame(fn);
}
function waitForWrapTransition(done) {
	if (onWrapTransitionEnd) wrap.removeEventListener("transitionend", onWrapTransitionEnd);
	onWrapTransitionEnd = (e) => {
		if (e.propertyName !== "margin-right") return;
		wrap.removeEventListener("transitionend", onWrapTransitionEnd);
		onWrapTransitionEnd = null;
		done && done();
	};
	wrap.addEventListener("transitionend", onWrapTransitionEnd);
}

// Mark which side tab is active (bold text)
function markActive(which) {
	if (tab) tab.classList.toggle("active", which === "edit");
	if (helpBtn) helpBtn.classList.toggle("active", which === "help");
	if (imagesBtn) imagesBtn.classList.toggle("active", which === "images");
}

let closedPanelAutoRightMarginPx;
function openPanel() {
	// If the panel is already open (e.g., switching Help ↔ Edit),
	// do NOT resnapshot or touch wrap margins; just ensure aria state.
	if (panel.classList.contains("open")) {
		panel.setAttribute("aria-hidden", "false");
		try {
			document.body.classList.add("panel-open");
		} catch (_) {}
		return;
	}

	// 1) replace auto with current px (compensated), for exactly one frame
	wrap.style.marginLeft = "auto";
	// 1) snapshot the centered 'auto' right margin in px while the panel is still closed
	closedPanelAutoRightMarginPx = snapshotAutoRightMarginPx();
	wrap.style.marginRight = closedPanelAutoRightMarginPx + "px";
	// 2) next frame, animate to vw
	nextFrame(() => {
		wrap.style.marginRight = PANEL_SHIFT_VW + "vw";
	});

	panel.classList.add("open");
	panel.setAttribute("aria-hidden", "false");
	try {
		document.body.classList.add("panel-open");
	} catch (_) {}
}
function closePanel() {
	const targetPx = closedPanelAutoRightMarginPx;
	markActive(null);

	// 2) start BOTH animations together
	//    - wrap animates margin-right back to the centered px snapshot
	//    - panel animates out (remove 'open' flips transform to translateX(100%))
	wrap.style.marginRight = targetPx + "px";
	panel.classList.remove("open");
	panel.setAttribute("aria-hidden", "true");

	// 3) wait for BOTH transitions to finish, then clear inline styles
	let wrapDone = false,
		panelDone = false;

	const onWrapEnd = (e) => {
		if (e.propertyName !== "margin-right") return;
		wrap.removeEventListener("transitionend", onWrapEnd);
		wrapDone = true;
		maybeCleanup();
	};

	const onPanelEnd = (e) => {
		if (e.propertyName !== "transform") return;
		panel.removeEventListener("transitionend", onPanelEnd);
		panelDone = true;
		maybeCleanup();
	};

	function maybeCleanup() {
		if (!(wrapDone && panelDone)) return;
		// restore auto margins after both animations complete
		wrap.style.marginRight = "";
		try {
			document.body.classList.remove("panel-open");
		} catch (_) {}
		// no need to touch margin-left
	}

	wrap.addEventListener("transitionend", onWrapEnd);
	panel.addEventListener("transitionend", onPanelEnd);
}

// Toggle which pane is visible in the editor panel
function showEditor() {
	if (helpPane) helpPane.style.display = "none";
	if (window.__imagesPane) window.__imagesPane.style.display = "none";
	if (ta) ta.style.display = "block";
	openPanel();
	markActive("edit");
	try {
		ta.focus();
	} catch (_) {}
}
function showHelp() {
	if (ta) ta.style.display = "none";
	if (window.__imagesPane) window.__imagesPane.style.display = "none";
	if (helpPane) helpPane.style.display = "block";
	openPanel();
	markActive("help");
}
function isHelpVisible() {
	return helpPane && getComputedStyle(helpPane).display !== "none";
}

tab.addEventListener("click", () => {
	if (panel.classList.contains("open") && ta && getComputedStyle(ta).display !== "none") {
		closePanel();
	} else {
		showEditor();
	}
});
// "New" → reload page without hash (fresh sheet)
if (newBtn) {
	newBtn.addEventListener("click", () => {
		// Preserve current URL (with hash) in history so Back returns to it
		try {
			history.pushState(null, "", location.href);
		} catch (_) {}
		// Navigate to base URL without hash
		location.assign(location.pathname + location.search);
	});
	positionSideTabs();
}
// Images → open panel showing images (toggle off if already showing)
if (imagesBtn) {
	imagesBtn.addEventListener("click", () => {
		if (
			panel.classList.contains("open") &&
			window.__imagesPane &&
			getComputedStyle(window.__imagesPane).display !== "none"
		) {
			closePanel();
		} else {
			showImages();
		}
	});
	positionSideTabs();
}
// Print → open native print dialog
if (printBtn) {
	printBtn.addEventListener("click", () => {
		window.print();
	});
}
// Help → open panel showing help (toggle off if already showing)
if (helpBtn) {
	helpBtn.addEventListener("click", () => {
		if (panel.classList.contains("open") && isHelpVisible()) {
			closePanel();
		} else {
			showHelp();
		}
	});
	positionSideTabs();
}

// Debounced live re-render as the user types
let tId = null;
function scheduleRender() {
	if (tId) cancelAnimationFrame(tId);
	tId = requestAnimationFrame(() => {
		tId = null;
		// Only on successful render do we update the URL hash inside doRenderFromEditor()
		doRenderFromEditor();
	});
}
ta.addEventListener("input", scheduleRender);

// Scroll sync on caret moves (non-input): clicks, arrows, selections.
ta.addEventListener("click", () => {
	__allowCaretSync = true;
	window.__wantsSync = true;
	syncScrollToCaret();
});
ta.addEventListener("keyup", (ev) => {
	// Only treat navigation keys as scroll-sync intent
	const nav = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End"];
	if (nav.includes(ev.key)) {
		__allowCaretSync = true;
		window.__wantsSync = true;
		syncScrollToCaret();
	}
});
// Mark user intent on input and then render (which triggers sync internally).
ta.addEventListener("input", () => {
	// typing should NOT trigger preview scroll sync
	scheduleRender();
});
document.addEventListener("selectionchange", () => {
	if (document.activeElement === ta && __allowCaretSync && window.__wantsSync) syncScrollToCaret();
});

// React to external hash changes: if decodes, replace editor content and re-render.
window.addEventListener("hashchange", () => {
	const rawFull = (location.hash || "").replace(/^#/, "");
	if (!rawFull) {
		// Empty hash → do nothing (leave current editor/render as-is)
		return;
	}
	if (/^z:/.test(rawFull)) {
		if (compressionAvailable()) {
			(async () => {
				try {
					const text = await inflateFromBase64Url(rawFull.slice(2));
					// Populate hidden meta + strip meta from editor
					window.__metaCidMap = parseCidMapEntries(text);
					ta.value = stripNonEditorSections(text);
					setEditorCaretToStart();
					__allowCaretSync = true; // user-triggered navigation: allow scroll sync
					// Ensure local CIDs directly from hidden meta (editor does not contain cidmap)
					try {
						await preloadFromMetaCidMap(window.__metaCidMap);
					} catch (_) {}
					doRenderFromEditor();
				} catch (e) {
					console.warn("[hash] hashchange inflate failed; ignoring.", e);
				}
			})();
		} else {
			console.warn("[hash] Compressed hashchange but CompressionStream unsupported; ignoring.");
		}
		return;
	}
	const decoded = fromBase64UrlUtf8(rawFull);
	if (decoded == null) {
		console.warn("[hash] hashchange with malformed hash; ignoring.");
		return;
	}
	// Populate hidden meta + strip meta from editor
	try {
		window.__metaCidMap = parseCidMapEntries(decoded);
	} catch (_) {
		window.__metaCidMap = [];
	}
	ta.value = stripNonEditorSections(decoded);
	__allowCaretSync = true; // user-triggered navigation: allow scroll sync
	// Ensure local CIDs directly from hidden meta
	try {
		preloadFromMetaCidMap(window.__metaCidMap).then(() => {}).catch(() => {});
	} catch (_) {}
	doRenderFromEditor();
});

// ===== Images tab: storage + UI (MVP) =====================================
// Global pane handle (scoped to IIFE but hung on window for tiny cross-calls)
window.__imagesPane = null;
function ensureImagesPane() {
	if (window.__imagesPane) return window.__imagesPane;
	const pane = document.createElement("div");
	pane.id = "imagesPane";
	pane.className = "images-pane";
	pane.innerHTML = `<div class="images-strip" id="imagesStrip"></div>`;
	panel.appendChild(pane);
	window.__imagesPane = pane;
	return pane;
}
function showImages() {
	ensureImagesPane();
	if (ta) ta.style.display = "none";
	if (helpPane) helpPane.style.display = "none";
	window.__imagesPane.style.display = "block";
	openPanel();
	markActive("images");
	refreshImagesUI();
}

const toastEl = document.getElementById("toast");
let toastTimer = null;
function toast(msg, ms = 1400) {
	if (!toastEl) return;
	toastEl.textContent = msg;
	toastEl.classList.add("show");
	if (toastTimer) clearTimeout(toastTimer);
	toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
}
function usageCountFor(hex) {
	try {
		const re = new RegExp(`cid:sha256-${hex}\\b`, "g");
		const m = (ta.value || "").match(re);
		return m ? m.length : 0;
	} catch (_) {
		return 0;
	}
}

// Image tile sizing helpers (fixed height, variable width from aspect ratio)
const TILE_H = 154; // px; must match --tile-h default
const IMG_TOP_MARGIN = 8; // px
const IMG_BOTTOM_MARGIN = 22; // px
const IMG_SIDE_MARGINS = 16; // 8px left + 8px right
function tileWidthPxFor(rec) {
	const th = Math.max(1, rec.th || rec.h || 1);
	const tw = Math.max(1, rec.tw || rec.w || 1);
	const imgHeight = Math.max(1, TILE_H - (IMG_TOP_MARGIN + IMG_BOTTOM_MARGIN));
	const imgWidth = Math.round((tw / th) * imgHeight);
	const tileWidth = Math.max(1, imgWidth + IMG_SIDE_MARGINS);
	return tileWidth;
}

// UI
function imageTileHTML(rec) {
	const n = usageCountFor(rec.id);
	const inuse = n > 0;
	const src = URL.createObjectURL(rec.thumb || rec.blob);
	const w = tileWidthPxFor(rec);
	return `
      <div class="image-tile ${inuse ? "inuse" : ""}" data-id="${rec.id}">
        <div class="tile-badge"${inuse ? "" : ' style="display:none"'}>In use (${n})</div>
        <div class="tile-ctrl ctrl-trash" title="Delete" aria-label="Delete">&#xf2ed;</div>
        <img alt="${rec.id}" src="${src}">
        <div class="tile-ctrl ctrl-copy" title="Copy Markdown" aria-label="Copy">&#xf24d;</div>
      </div>
    `;
}
function addTileHTML() {
	return `
      <div class="add-tile" id="addImageTile" title="Add image">
        <span class="plus-glyph" aria-hidden="true">+</span>
        <div class="label">Add Image</div>
      </div>
    `;
}
function ensureAddDialog() {
	let dlg = document.getElementById("addImageDialog");
	if (dlg) return dlg;
	dlg = document.createElement("dialog");
	dlg.id = "addImageDialog";
	dlg.innerHTML = `
      <div class="aid-head">Add Image</div>
      <div class="aid-body">
        <div class="aid-row">
          <button type="button" class="aid-btn" data-action="disk">From disk…</button>
          <span class="aid-note">Local-only: stays in this browser.</span>
        </div>
        <div class="aid-row">
          <input type="url" class="aid-input" placeholder="https://example.com/image.png" aria-label="Image URL" />
          <button type="button" class="aid-btn primary" data-action="link">Add from link</button>
        </div>
        <div class="aid-note">
          Note: Local images are <b>not</b> included in the shareable link (#hash).
          Images added via link will also appear when you share your sheet.
        </div>
        <div class="aid-note">
          Tip: Use Google Drive to share your images.
          <a href="#" class="aid-link" data-action="help-drive">Learn more</a>.
        </div>
      </div>
      <div class="aid-actions">
        <button type="button" class="aid-btn" data-action="close">Close</button>
      </div>
    `;
	document.body.appendChild(dlg);
	return dlg;
}
function appendCidMapLine(hex, url) {
	try {
		// Maintain in-memory canonical cidmap instead of touching editor
		const arr = Array.isArray(window.__metaCidMap) ? window.__metaCidMap : (window.__metaCidMap = []);
		const h = String(hex || "").toLowerCase();
		const u = String(url || "");
		if (!/^[0-9a-f]{64}$/.test(h) || !/^https:\/\//i.test(u)) return;
		const ix = arr.findIndex((e) => e.hex === h);
		if (ix === -1) {
			arr.push({ hex: h, url: u });
		} else {
			arr[ix] = { hex: h, url: u };
		}
		// Persist new hash; editor text is unchanged
		updateHashFromEditor(buildHashTextFromEditorAndMeta());
	} catch (e) {
		console.warn("[images] appendCidMapLine failed:", e);
	}
}
async function handleAddFromDisk() {
	const input = document.createElement("input");
	input.type = "file";
	input.accept = "image/*";
	input.multiple = false;
	input.click();
	input.onchange = async () => {
		const file = (input.files && input.files[0]) || null;
		if (!file) return;
		if (file.size > SOFT_LIMIT_BYTES) {
			alert(
				`That file is too large (${bytesToHuman(file.size)}). The soft limit is ${bytesToHuman(
					SOFT_LIMIT_BYTES
				)}.`
			);
			return;
		}
		try {
			const { hex, bytesLen } = await sha256HexOfBlob(file);
			const id = hex;
			const existing = await getImage(id);
			if (existing) {
				toast("Image already added");
				return;
			}
			const { thumb, tw, th, w, h } = await makeThumb(file);
			const rec = {
				id,
				blob: file,
				mime: file.type || "application/octet-stream",
				bytes: bytesLen,
				w,
				h,
				addedAt: Date.now(),
				lastUsed: 0,
				thumb,
				tw,
				th,
			};
			await putImage(rec);
			toast("Image added");
			refreshImagesUI();
		} catch (e) {
			console.warn("[images] add-from-disk failed:", e);
			alert("Failed to add image from disk.");
		}
	};
}
async function handleAddFromLink(url) {
	try {
		if (!/^https:\/\//i.test(url)) {
			alert("Please provide a valid HTTPS image URL.");
			return;
		}
		const { blob, mime } = await fetchBlobViaLink(url);
		if (blob.size > SOFT_LIMIT_BYTES) {
			alert(`That file is too large (${bytesToHuman(blob.size)}).`);
			return;
		}
		const { hex, bytesLen } = await sha256HexOfBlob(blob);
		const id = hex;
		const existing = await getImage(id);
		if (existing) {
			appendCidMapLine(id, url);
			toast("Image already cached; link remembered");
			refreshImagesUI();
			return;
		}
		const { thumb, tw, th, w, h } = await makeThumb(blob);
		const rec = { id, blob, mime, bytes: bytesLen, w, h, addedAt: Date.now(), lastUsed: 0, thumb, tw, th };
		await putImage(rec);
		appendCidMapLine(id, url);
		toast("Image added from link");
		refreshImagesUI();
	} catch (e) {
		console.warn("[images] add-from-link failed:", e);
		alert("Failed to fetch image from link. The site may block cross-origin downloads.");
	}
}
async function refreshImagesUI() {
	try {
		ensureImagesPane();
		const strip = document.getElementById("imagesStrip");
		if (!strip) return;
		const all = await getAllImages();
		all.sort((a, b) => {
			const luA = a.lastUsed || 0,
				luB = b.lastUsed || 0;
			if (luA !== luB) return luB - luA;
			const aa = a.addedAt || 0,
				ab = b.addedAt || 0;
			return ab - aa;
		});
		strip.innerHTML = addTileHTML() + all.map(imageTileHTML).join("");
		wireImagesUI();
	} catch (e) {
		console.warn("[images] refresh failed:", e);
	}
}
function wireImagesUI() {
	const strip = document.getElementById("imagesStrip");
	if (!strip) return;
	const add = document.getElementById("addImageTile");
	if (add) {
		add.onclick = async () => {
			const dlg = ensureAddDialog();
			try {
				dlg.showModal();
			} catch (_) {
				dlg.setAttribute("open", "open");
			}
			const onClick = async (ev) => {
				const t = ev.target;
				if (!(t instanceof HTMLElement)) return;
				const action = t.getAttribute("data-action");
				if (!action) return;
				if (action === "close") {
					dlg.close && dlg.close();
					dlg.removeEventListener("click", onClick);
					dlg.parentElement && dlg.parentElement.removeChild(dlg); // dispose to reset state
					return;
				}
				if (action === "help-drive") {
					ev.preventDefault();
					dlg.close && dlg.close();
					dlg.removeEventListener("click", onClick);
					dlg.parentElement && dlg.parentElement.removeChild(dlg); // dispose to reset state
					showHelp();
					const target = document.getElementById("help-drive");
					if (target) {
						target.scrollIntoView({ block: "start", behavior: "smooth" });
					}
					return;
				}
				if (action === "disk") {
					await handleAddFromDisk();
				} else if (action === "link") {
					const input = dlg.querySelector(".aid-input");
					const url = ((input && input.value) || "").trim();
					if (!url) {
						alert("Please paste an HTTPS image URL.");
						return;
					}
					await handleAddFromLink(url);
				}
			};
			dlg.addEventListener("click", onClick);
			dlg.addEventListener("close", () => {
				try {
					dlg.removeEventListener("click", onClick);
				} catch (_) {}
			});
		};
	}
	strip.addEventListener("click", async (ev) => {
		const target = ev.target;
		const tile = target.closest(".image-tile");
		if (!tile) return;
		const id = tile.getAttribute("data-id");
		if (!id) return;
		if (target.classList.contains("ctrl-copy")) {
			ev.stopPropagation();
			const md = `![alt](cid:sha256-${id})`;
			try {
				await navigator.clipboard.writeText(md);
				toast("Markdown copied");
				await touchLastUsed(id);
				refreshImagesUI();
			} catch (_) {
				alert("Failed to copy to clipboard.");
			}
		} else if (target.classList.contains("ctrl-trash")) {
			ev.stopPropagation();
			const n = usageCountFor(id);
			if (n > 0) {
				const ok = confirm(`This image is referenced ${n} time(s). Delete anyway?`);
				if (!ok) return;
			}
			try {
				await deleteImage(id);
				toast("Image deleted");
				refreshImagesUI();
			} catch (_) {
				alert("Failed to delete image.");
			}
		}
	});
}
// Live-update usage badges on editor input
ta.addEventListener("input", () => {
	const strip = document.getElementById("imagesStrip");
	if (!strip) return;
	strip.querySelectorAll(".image-tile").forEach((tile) => {
		const id = tile.getAttribute("data-id");
		const n = usageCountFor(id);
		const badge = tile.querySelector(".tile-badge");
		if (n > 0) {
			tile.classList.add("inuse");
			if (badge) {
				badge.style.display = "inline-block";
				badge.textContent = `In use (${n})`;
			}
		} else {
			tile.classList.remove("inuse");
			if (badge) {
				badge.style.display = "none";
			}
		}
	});
});

// ===== Bootstrap initial render (after fonts gate, before first paint) =====
(async function bootstrap() {
	// Decide initial editor text: prefer #hash if decodable; else existing ta.value
	let textFromHash = null;
	try {
		if (typeof __decodeCurrentHash === "function") {
			textFromHash = await __decodeCurrentHash();
		}
	} catch (_) {}

	if (textFromHash != null) {
		// Use hash text → pull meta into memory, strip from editor, ensure local CIDs, then render
		try {
			window.__metaCidMap = parseCidMapEntries(textFromHash);
		} catch (_) {
			window.__metaCidMap = [];
		}
		ta.value = stripNonEditorSections(textFromHash);
		setEditorCaretToStart();
		// Preload images directly from hidden meta (editor no longer contains cidmap)
		try {
			await preloadFromMetaCidMap(window.__metaCidMap);
		} catch (_) {}
		doRenderFromEditor();
	} else {
		// No hash → current editor text was seeded from embedded XML
		await preloadCidmapFromText(ta.value);
		renderFromRoot(initialRoot);
	}
})();

// Print hooks: eagerly hydrate all placeholders before print
try {
	console.info(
		"[EotE] Dev helper ready: call window.printDecodedHash() to log the decoded editor text from the URL hash."
	);
} catch (_) {}
window.addEventListener("beforeprint", () => {
	try {
		hydrateImages(document.getElementById("app") || document.body, { eager: true });
	} catch (_) {}
});
window.addEventListener("afterprint", () => {
	// Keep object URLs alive; cleanup happens on re-render
});
