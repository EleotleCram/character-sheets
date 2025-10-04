import { simulatePagination } from "./pagination.js";
import {
	xmlToCustomMarkdown,
	customMarkdownToXml,
	patchDomFromEditorBody,
	readCidMapText,
	applyHashPayloadToDom,
	domToHashText
} from "./custom-syntax.js";
import { renderDerived, renderHeader, renderCharacteristics,
	renderGear, renderWeapons, renderSkills, renderCritical, renderExperience, renderAppearance, renderBackstory, renderPersonality, renderCreed, renderObligations, renderMotivations, renderNotes } from "./render-other-sections.js";
import { renderAllSkillsNarrow } from "./inlay.js";
import {
	hydrateImages,
	preloadCidmapFromText
} from "./images-core.js";
import { ensureTalentDeltas, resetTalentDeltas } from "./derived-deltas.js";
import { currentEditorSectionName, scrollRenderedSectionIntoView } from "./caret-sync.js";
import { __decodeCurrentHash, updateHashFromEditor } from "./url-hash.js";
import { initImagesTab } from "./images-tab.js";
import { initShareTab } from "./share-tab.js";

// (pruned unused helpers)

const app = document.getElementById("app");

// --- RENDERERS -------------------------------------------------------------

// --- DISPATCH BY SOURCE ORDER (factored into a function) -------------------
function renderFromRoot(root) {
	// Clear previous render
	// Build a pool of already-hydrated images keyed by CID so hydration can reuse nodes.
	try {
		const pool = new Map();
		(app.querySelectorAll('img[data-cid]') || []).forEach((img) => {
			try {
				const hex = (img.getAttribute("data-cid") || "").toLowerCase();
				if (hex && !pool.has(hex)) {
					// Detach from DOM but keep the same element for reuse.
					if (img.parentElement) img.parentElement.removeChild(img);
					pool.set(hex, img);
				}
			} catch (_) {}
		});
		window.__imgPool = pool;
	} catch (_) {
		window.__imgPool = null;
	}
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
	// Clear the image pool after this render pass; any unused entries will be GC'd.
	try {
		window.__imgPool = null;
	} catch (_) {}
}

// ===== Initial boot: capture source → render once =====
const sourceRoot = document.querySelector("CharacterSheet");
if (sourceRoot) ensureTalentDeltas(sourceRoot);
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

// Parse editor → update DOM (content only) → render → update hash from DOM.
function doRenderFromEditor() {
	let xmlInner = "";
	try {
		xmlInner = customMarkdownToXml(ta.value);
	} catch (e) {
		console.warn("[render] Editor parse failed; not updating view/hash:", e);
		return false;
	}
	try {
		// Apply new content minimally into the persistent DOM root
		// (preserve <CidMap>/<Meta>, update only changed nodes/attributes/text)
		patchDomFromEditorBody(sourceRoot, ta.value);
		const td = ensureTalentDeltas(sourceRoot);
		// Mirror editor ONLY when base changes caused programmatic Derived rewrites.
		if (td && td.changedFromBase) {
			const selStart = (() => { try { return ta.selectionStart; } catch(_) { return 0; } })() ?? 0;
			const selEnd = (() => { try { return ta.selectionEnd; } catch(_) { return selStart; } })() ?? selStart;
			const prevScrollTop = (() => { try { return ta.scrollTop; } catch(_) { return 0; } })() ?? 0;
			window.__suspendEditorInput = true;
			try {
				const newText = xmlToCustomMarkdown(sourceRoot);
				ta.value = newText;
				// Restore caret and scroll to where the user left them.
				try {
					const clamp = (n) => Math.max(0, Math.min(newText.length, n | 0));
					const a = clamp(selStart);
					const b = clamp(selEnd);
					ta.setSelectionRange(a, b);
					ta.scrollTop = prevScrollTop;
				} catch (_) {}
			} finally {
				window.__suspendEditorInput = false;
			}
		}
		// Render from a clone so the source stays in DOM
		const root = sourceRoot.cloneNode(true);
		document.body.appendChild(root); // renderFromRoot expects an attached node and will remove it
		// Prep URL cleanup: snapshot current and reset for this render
		window.__oldCidUrlMapForCleanup = window.__cidUrlMap ? new Map(window.__cidUrlMap) : null;
		window.__cidUrlMap = new Map();
		renderFromRoot(root);
		// Only on successful render do we persist to hash (from DOM)
		updateHashFromEditor(domToHashText(sourceRoot));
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
const panel = document.getElementById("sidePanel");
window.__wantsSync = false; // navigation-intent flag (true only for non-edit navigation)
const wrap = document.querySelector(".wrap");
const newBtn = document.getElementById("newTab");
const helpBtn = document.getElementById("helpTab");
const printBtn = document.getElementById("printTab");
const shareBtn = document.getElementById("shareTab");
const imagesBtn = document.getElementById("imagesTab");
const ta = document.getElementById("editorText");
const helpPane = document.getElementById("helpContent");
// Guard to suppress treating programmatic editor updates as user edits
window.__suspendEditorInput = false;

// Stack side tabs vertically: Edit → New → Help (no gaps), responsive to size/font
function positionSideTabs() {
	try {
		const all = [tab, newBtn, imagesBtn, helpBtn, printBtn, shareBtn].filter(Boolean);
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
	ta.value = xmlToCustomMarkdown(sourceRoot);
} catch (e) {
	ta.value = "";
}
// Place caret at start to avoid initial "scroll to last section".
setEditorCaretToStart();

// ---- One-frame px snap → animate to vw; reverse on close ----
const PANEL_SHIFT_VW = 52.25;

function snapshotAutoRightMarginPx() {
	const m = getComputedStyle(wrap).marginRight; // often returns used px even when 'auto'
	return parseFloat(m) || 0;
}
function nextFrame(fn) {
	requestAnimationFrame(fn);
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

// Toggle which pane is visible in the side panel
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

const imagesApi = initImagesTab({ panel, helpPane, ta, sourceRoot, openPanel, closePanel, markActive, showHelp });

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
	imagesBtn.addEventListener("click", () => imagesApi.toggle());
	positionSideTabs();
}
// Share → open dialog with minimized link + copy
const shareApi = initShareTab({ ta, sourceRoot });
if (shareBtn) shareBtn.addEventListener("click", () => shareApi.open());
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
ta.addEventListener("input", () => {
	if (window.__suspendEditorInput) return;
	scheduleRender();
});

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
	if (window.__suspendEditorInput) return;
	scheduleRender();
});
document.addEventListener("selectionchange", () => {
	if (document.activeElement === ta && __allowCaretSync && window.__wantsSync) syncScrollToCaret();
});

// React to external hash changes: decode → apply to DOM → editor text from DOM → preload → render
window.addEventListener("hashchange", () => {
	(async () => {
		const text = await __decodeCurrentHash();
		if (text == null) return; // malformed/empty → keep current state
		applyHashPayloadToDom(sourceRoot, text);
		// After applying hash, re-infer talent deltas from DOM before first render
		resetTalentDeltas();
		ensureTalentDeltas(sourceRoot);
		// Recompute editor view from DOM (no CidMap/Meta)
		try {
			ta.value = xmlToCustomMarkdown(sourceRoot);
			setEditorCaretToStart();
			__allowCaretSync = true;
		} catch (_) {}
		// Preload images from DOM <CidMap>
		try {
			const cidText = readCidMapText(sourceRoot);
			await preloadCidmapFromText(cidText);
		} catch (_) {}
		// Render from DOM clone
		const clone = sourceRoot.cloneNode(true);
		document.body.appendChild(clone);
		// Prep URL cleanup: snapshot current and reset for this render
		window.__oldCidUrlMapForCleanup = window.__cidUrlMap ? new Map(window.__cidUrlMap) : null;
		window.__cidUrlMap = new Map();
		renderFromRoot(clone);
	})();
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
		// Apply payload into DOM; editor derives from DOM (no cidmap/meta)
		applyHashPayloadToDom(sourceRoot, textFromHash);
		// Infer talent deltas from DOM immediately after applying hash
		resetTalentDeltas();
		ensureTalentDeltas(sourceRoot);
		ta.value = xmlToCustomMarkdown(sourceRoot);
		setEditorCaretToStart();
		// Preload images from DOM <CidMap>
		try {
			const cidText = readCidMapText(sourceRoot);
			await preloadCidmapFromText(cidText);
		} catch (_) {}
		// Render from DOM clone
		const clone = sourceRoot.cloneNode(true);
		document.body.appendChild(clone);
		// Prep URL cleanup: snapshot current and reset for this render
		window.__oldCidUrlMapForCleanup = window.__cidUrlMap ? new Map(window.__cidUrlMap) : null;
		window.__cidUrlMap = new Map();
		renderFromRoot(clone);
	} else {
		// No hash → seed editor from embedded DOM and preload cidmap from DOM
		try {
			// Ensure deltas are inferred from embedded DOM before initial editor seed
			ensureTalentDeltas(sourceRoot);
			ta.value = xmlToCustomMarkdown(sourceRoot);
			setEditorCaretToStart();
		} catch (_) {}
		await (async () => {
			const cidText = readCidMapText(sourceRoot);
			await preloadCidmapFromText(cidText);
		})();
		// Render from DOM clone
		const clone = sourceRoot.cloneNode(true);
		document.body.appendChild(clone);
		renderFromRoot(clone);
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
