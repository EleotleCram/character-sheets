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

// md2html: very small markdown-to-HTML (currently only *bold*)
function md2html(str) {
	if (!str) return "";
	// Markdown image → placeholder span (allow https:, data:, cid:sha256-<hex>)
	const imgRe = /!\[([^\]]*?)\]\(\s*([^)\\\s]+(?:\([^)]*\)[^)\\\s]*)?)\s*(?:"([^"]*?)")?\s*\)/g;
	function allowedSrc(src) {
		try {
			if (!src) return null;
			const m = src.match(/^cid:sha256-([0-9a-f]{64})$/i);
			if (m) return `cid:sha256-${m[1].toLowerCase()}`;
			return null;
		} catch (_) {
			return null;
		}
	}
	const withImgs = String(str).replace(imgRe, (_, altRaw, srcRaw, metaRaw) => {
		const alt = (altRaw || "").replace(/"/g, "&quot;");
		const srcOk = allowedSrc((srcRaw || "").trim());
		const meta = (metaRaw || "").replace(/"/g, "&quot;");
		// If disallowed/empty, leave data-src empty so hydration shows an error box
		return `<span class="img-ph" data-src="${srcOk || ""}" data-alt="${alt}" data-meta="${meta}"></span>`;
	});
	return withImgs
		.replace(/\*(.+?)\*/g, "<b>$1</b>") // *bold*
		.replace(/_{3,}/g, '<span class="writein fill"></span>') // inline _____ → fill
		.replace(/\bD12\b/g, '<span class="dice-inline d12"></span>')
		.replace(/\bD8\b/g, '<span class="dice-inline d8"></span>');
}

// Return lines exactly as the author intended.
//
// Rules:
// - Uniformly dedent based on the smallest indent of any non-empty line.
// - If there is at least one non-empty line, drop at most ONE leading and
//   ONE trailing empty line (structural newlines from HTML formatting).
// - Preserve internal blank lines as ''.
// - If the section is whitespace-only: blank lines = newlineCount - 1.
// - If el is missing, synthesize `fallbackCount` empty lines.
function sectionLines(el, opts = {}) {
	const { fallbackCount = 0, minLinesIfEmpty = 0 } = opts;
	const raw = el ? el.textContent.replace(/\r/g, "") : null;

	if (raw == null) {
		return { hasContent: false, lines: Array.from({ length: fallbackCount }, () => ""), raw: "" };
	}

	// Whitespace-only?
	const hasAnyNonWS = /\S/.test(raw);

	// Split to physical lines first
	let lines = raw.split("\n");

	// Compute minimal common indent across non-empty lines
	let minIndent = Infinity;
	for (const line of lines) {
		if (/\S/.test(line)) {
			// non-empty
			const m = line.match(/^[ \t]*/)[0];
			minIndent = Math.min(minIndent, m.length);
		}
	}
	if (!Number.isFinite(minIndent)) minIndent = 0;

	// Dedent all lines by minIndent
	lines = lines.map((l) => l.replace(new RegExp(`^[ \\t]{0,${minIndent}}`), ""));

	if (!hasAnyNonWS) {
		// Pure whitespace: count blanks as newlineCount - 1
		const nls = Math.max(0, lines.length - 1);
		const blanks = Math.max(minLinesIfEmpty, nls - 1); // lines between newlines
		return { hasContent: false, lines: Array.from({ length: blanks }, () => ""), raw };
	}

	// Trim per line, but keep empties as empty strings
	lines = lines.map((l) => l.trim());

	// If there is at least one non-empty line, drop at most ONE leading/trailing empty
	const hasReal = lines.some((l) => l.length > 0);
	if (hasReal) {
		if (lines.length && lines[0] === "") lines.shift(); // leading structural empty
		if (lines.length && lines[lines.length - 1] === "") lines.pop(); // trailing structural empty
	}

	return { hasContent: true, lines, raw };
}

// Inline SVG builders (no <use>), using corrected viewBoxes.
function makeD12() {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", "dicon");
	svg.setAttribute("viewBox", "98.360413 141.49779 14.5 15.195");
	const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
	p.setAttribute("style", "fill:none;stroke:#000;stroke-width:0.4;stroke-linejoin:miter;stroke-miterlimit:10");
	p.setAttribute(
		"d",
		"M 98.860324,146.90205 101.1607,147.64949 M 101.43863,154.83726 102.86034,152.88044 M 109.78219,154.83726 108.36048,152.88044 M 112.36049,146.90205 110.06012,147.64949 M 105.61041,141.99783 V 144.41659 M 105.61041,144.41659 110.06012,147.64949 108.36048,152.88044 H 102.86034 L 101.1607,147.64949 Z M 105.61041,141.99783 109.78219,143.35332 112.3605,146.90205 V 151.28853 L 109.78219,154.83726 105.61041,156.19275 101.43863,154.83726 98.860326,151.28853 V 146.90205 L 101.43863,143.35332 Z"
	);
	svg.appendChild(p);
	return svg;
}
function makeD8() {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", "dicon");
	svg.setAttribute("viewBox", "106.77828 100.39321 15.317001 19.121");
	const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
	p.setAttribute("style", "fill:none;stroke:#000;stroke-width:0.4;stroke-linejoin:bevel;stroke-miterlimit:10");
	p.setAttribute(
		"d",
		"M 114.58013,100.98607 114.45658,115.07095 114.21931,118.89463 M 107.40265,111.08548 114.20309,119.01417 121.43332,111.03616 M 114.5801,100.89325 107.34267,111.04047 114.47803,115.16629 121.48462,110.99256 Z"
	);
	svg.appendChild(p);
	return svg;
}
function hydrateInlineDice(container) {
	container.querySelectorAll(".dice-inline.d12").forEach((n) => {
		const svg = makeD12();
		n.replaceWith(svg);
	});
	container.querySelectorAll(".dice-inline.d8").forEach((n) => {
		const svg = makeD8();
		n.replaceWith(svg);
	});
	// Immediately hydrate images in the same container
	try {
		hydrateImages(container);
	} catch (_) {}
}

// --- Image Hydration -------------------------------------------------------
if (!window.__cidUrlMap) window.__cidUrlMap = new Map(); // hex -> { url, count }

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
function ensureCrossOrigin(img, src) {
	if (/^https:\/\//i.test(src)) img.setAttribute("crossorigin", "anonymous");
}
// --- CORS proxy helpers (for hosts that block direct fetches) --------------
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
function findOrigLinkForCid(hex) {
	try {
		const src = String((document.getElementById("editorText") || {}).value || "");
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
async function fetchBlobViaLink(url) {
	const res = await fetch(viaCorsProxy(url), { redirect: "follow", credentials: "omit", cache: "no-store" });
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const ct = res.headers.get("content-type") || "application/octet-stream";
	const b = await res.blob();
	return { blob: b, mime: ct };
}
async function ensureCidFromLink(hex) {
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
async function resolveCidWithFallback(hex) {
	let url = null;
	try {
		const rec = await getImage(hex);
		if (!rec) {
			// Try to populate from editor-stored link mapping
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
function makeMissingCidBox(dim, hex, rehydrate) {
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
function pixelsPerMM() {
	const probe = document.createElement("div");
	probe.style.position = "absolute";
	probe.style.left = "-10000mm";
	probe.style.top = "-10000mm";
	probe.style.width = "100mm";
	probe.style.height = "100mm";
	document.body.appendChild(probe);
	const px = probe.getBoundingClientRect().width / 100;
	probe.remove();
	return px;
}
function hydrateImages(container, { eager = false } = {}) {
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
		const rehydrateSelf = () => {
			const n = document.createElement("span");
			n.className = "img-ph";
			n.setAttribute("data-src", src);
			n.setAttribute("data-alt", alt);
			n.setAttribute("data-meta", meta);
			ph.replaceWith(n);
			hydrateImages(container, { eager: true });
		};
		if (!src) {
			ph.replaceWith(makeErrorBox(dim, alt, null));
			return;
		}
		const mCid = src.match(/^cid:sha256-([0-9a-f]{64})$/i);
		if (mCid) {
			const hex = mCid[1].toLowerCase();
			(async () => {
				const url = await resolveCid(hex);
				if (!url) {
					ph.replaceWith(makeMissingCidBox(dim, hex, rehydrateSelf));
					return;
				}
				const img = new Image();
				img.alt = alt;
				img.decoding = "async";
				img.loading = eager ? "eager" : "lazy";
				img.referrerPolicy = "no-referrer";
				setImgBoxStyles(img, dim, fit);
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

function diceFromText(txt) {
	const frag = document.createDocumentFragment();
	const parts = [...txt.matchAll(/(\d+)\s*(Proficiency|Ability)/gi)];
	parts.forEach((m, i) => {
		const count = parseInt(m[1], 10);
		const maker = m[2].toLowerCase() === "proficiency" ? makeD12 : makeD8;
		for (let k = 0; k < count; k++) frag.appendChild(maker());
		if (i < parts.length - 1) {
			const plus = document.createElement("span");
			plus.className = "dice-plus";
			plus.textContent = "+";
			frag.appendChild(plus);
		}
	});
	const span = document.createElement("span");
	span.className = "dice";
	span.appendChild(frag);
	return span;
}

function pill(label, valHTML) {
	const sp = document.createElement("span");
	sp.className = "pill";
	sp.innerHTML = `${label}: <b>${valHTML}</b>`;
	return sp;
}

function mkCard(titleHTML, srcEl) {
	const s = document.createElement("section");
	s.className = "card";
	const notitle = !!(srcEl && srcEl.hasAttribute("notitle"));
	if (srcEl && srcEl.tagName) s.dataset.section = srcEl.tagName;
	if (titleHTML && !notitle) {
		const h = document.createElement("h2");
		h.innerHTML = titleHTML;
		s.appendChild(h);
	}
	return s;
}

// --- Two-way derived thresholds -------------------------------------------
// Maintain stable talent deltas that adjust when user edits totals directly.
// Displayed totals are always: 10 + CurrentStat + TalentDelta
function ensureTalentDeltas(root) {
	if (!window.__talentDeltas) {
		window.__talentDeltas = { wound: 0, strain: 0, soak: 0 };
	}
	if (!window.__lastXmlTotals) {
		window.__lastXmlTotals = { wounds: null, strain: null, soak: null };
	}
	if (!window.__lastBases) {
		window.__lastBases = { brawn: null, willpower: null, armorSoak: null };
	}
	const getInt = (sel, d = 0) => {
		const el = root.querySelector(sel);
		if (!el) return d;
		const v = parseInt(String(el.textContent || "").trim(), 10);
		return Number.isFinite(v) ? v : d;
	};
	const brawn = getInt("Characteristics > Brawn", 0);
	const willpower = getInt("Characteristics > Willpower", 0);
	const xmlWounds = getInt("Derived > Wounds", 10 + brawn);
	const xmlStrain = getInt("Derived > Strain", 10 + willpower);
	// Soak base = Brawn + armorSoak parsed from Gear
	const gearText = String(root.querySelector("Gear")?.textContent || "");
	const armorSoak = (gearText.match(/\+(\d+)\s*soak/gi) || [])
		.map((s) => parseInt(s.replace(/[^0-9]/g, ""), 10) || 0)
		.reduce((a, b) => a + b, 0);
	const soakBase = brawn + armorSoak;
	const xmlSoak = getInt("Derived > Soak", soakBase);

	const woundsBase = 10 + brawn;
	const strainBase = 10 + willpower;

	// On first run, initialize deltas from current XML totals.
	const firstRun =
		window.__lastXmlTotals.wounds === null &&
		window.__lastXmlTotals.strain === null &&
		window.__lastXmlTotals.soak === null;
	if (firstRun) {
		window.__talentDeltas.wound = Math.max(0, xmlWounds - (10 + brawn));
		window.__talentDeltas.strain = Math.max(0, xmlStrain - (10 + willpower));
		window.__talentDeltas.soak = Math.max(0, xmlSoak - soakBase);
		window.__lastXmlTotals = { wounds: xmlWounds, strain: xmlStrain, soak: xmlSoak };
		window.__lastBases = { brawn, willpower, armorSoak };
		return;
	}

	// Detect direct edits to totals by comparing to last seen XML totals.
	const userEditedWounds = window.__lastXmlTotals.wounds !== xmlWounds;
	const userEditedStrain = window.__lastXmlTotals.strain !== xmlStrain;
	const userEditedSoak = window.__lastXmlTotals.soak !== xmlSoak;

	// Detect base changes (characteristics/gear) since last pass.
	const baseChangedWounds = window.__lastBases.brawn !== brawn;
	const baseChangedStrain = window.__lastBases.willpower !== willpower;
	const baseChangedSoak = window.__lastBases.brawn !== brawn || window.__lastBases.armorSoak !== armorSoak;

	if (userEditedWounds || baseChangedWounds) {
		// Adopt new wounds total → update wound delta against CURRENT brawn
		const newDelta = xmlWounds - woundsBase;
		window.__talentDeltas.wound = Math.max(0, newDelta);
	}
	if (userEditedStrain || baseChangedStrain) {
		// Adopt new strain total → update strain delta against CURRENT willpower
		const newDelta = xmlStrain - strainBase;
		window.__talentDeltas.strain = Math.max(0, newDelta);
	}
	if (userEditedSoak || baseChangedSoak) {
		// Adopt new soak total → update soak delta against CURRENT (brawn + armorSoak)
		const newDelta = xmlSoak - soakBase;
		window.__talentDeltas.soak = Math.max(0, newDelta);
	}

	// Update last seen XML totals for next comparison
	window.__lastXmlTotals = { wounds: xmlWounds, strain: xmlStrain, soak: xmlSoak };
	window.__lastBases = { brawn, willpower, armorSoak };
}

const app = document.getElementById("app");

// --- RENDERERS -------------------------------------------------------------

// --- Webfont loading gate (prevents fallback→webfont flicker) -------------
(function fontLoadingGate() {
	try {
		document.body.classList.add("fonts-loading");
		const bar = document.createElement("div");
		bar.id = "fontProgress";
		document.body.appendChild(bar);
		let stop = false,
			prog = 0;
		function tick() {
			if (stop) return;
			// Ease towards ~90% while waiting
			prog = Math.min(90, prog + 0.8 + Math.random() * 1.2);
			bar.style.width = prog + "vw";
			requestAnimationFrame(tick);
		}
		tick();
		function done() {
			if (stop) return;
			stop = true;
			bar.style.width = "100vw";
			setTimeout(() => {
				document.body.classList.remove("fonts-loading");
				bar.remove();
			}, 260);
		}
		if (document.fonts && document.fonts.ready) {
			document.fonts.ready.then(done);
			setTimeout(done, 5000);
		} else {
			setTimeout(done, 50);
		}
	} catch (_) {}
})();

function renderMarkdownSection(title, el, opts = {}) {
	const { pClass = "", injectCredits = false, modeSkillsTable = false } = opts;

	const sec = mkCard(title, el);
	const { hasContent, lines } = sectionLines(el, { minLinesIfEmpty: 0 });
	if (!hasContent && lines.length === 0) {
		app.appendChild(sec);
		hydrateInlineDice(sec);
		return;
	}

	// Small scoped helpers
	const writeInLine = () => `<span class="writein line"></span>`;
	const writeInBlock = () => `<span class="writein block"></span>`;
	const writeInFill = () => `<span class="writein fill"></span>`;
	const boxesHTML = (n) =>
		`<div class="boxes">${Array.from({ length: n }, () => `<span class="box"></span>`).join("")}</div>`;

	// Bullet cells:
	//   eatLeadingStar=true  -> consume an optional leading '*' (for two-col mode convenience)
	//   eatLeadingStar=false -> DO NOT consume leading '*' (preserve bold like "*Bounty:*")
	function renderBulletCell(raw, eatLeadingStar = true) {
		let s0 = (raw || "").trim();
		if (eatLeadingStar) s0 = s0.replace(/^\s*\*\s*/, "").trim(); // optional '*' + space
		if (!s0) return writeInLine();

		// "Label: ______" → label + flex fill
		const colon = s0.match(/^(.+?):\s*(?:_+)?\s*$/);
		if (colon) {
			return `<div class="li-row"><span>${md2html(colon[1].trim())}:</span>${writeInFill()}</div>`;
		}

		// Any underscores anywhere → label + flex fill
		if (/_{3,}/.test(s0)) {
			const before = s0
				.replace(/_{3,}.*/, "")
				.replace(/:\s*$/, "")
				.trim();
			if (before) return `<div class="li-row"><span>${md2html(before)}:</span>${writeInFill()}</div>`;
			return `<div class="li-row">${writeInFill()}</div>`;
		}

		// Gear boxes "×N"
		const m = s0.match(/(?:×|x|X)\s*(\d+)\b/);
		const label = md2html(s0.replace(/(?:×|x|X)\s*\d+\b/, "").trim());
		const n = m ? parseInt(m[1], 10) || 0 : 0;
		return `${label}${n > 0 ? `<br>${boxesHTML(n)}` : ""}`;
	}

	// ---------- Mode A: Two-column bulletted list ----------
	function renderModeTwoColumnBullettedList() {
		const rows = lines.map((line) => {
			if (!line || !line.trim()) return ["", ""];
			const ix = line.indexOf("|");
			return ix === -1 ? [line, ""] : [line.slice(0, ix), line.slice(ix + 1)];
		});

		// In two-col mode, allow a leading '*' per cell for human-friendly input
		const leftLis = rows.map(([L]) => `<li>${renderBulletCell(L, true)}</li>`).join("");
		const rightLis = rows.map(([, R]) => `<li>${renderBulletCell(R, true)}</li>`).join("");

		if (injectCredits) {
			sec.insertAdjacentHTML(
				"beforeend",
				`
          <div class="gear-columns">
            <div class="gear-col"><ul>${leftLis}</ul></div>
            <div class="gear-col">
              <div class="credits"><h2 style="display:inline-block;">Credits</h2>
                <div class="writein" style="min-width:61mm;"></div>
              </div>
              <ul>${rightLis}</ul>
            </div>
          </div>
        `
			);
		} else {
			sec.insertAdjacentHTML(
				"beforeend",
				`
          <div class="gear-columns">
            <div class="gear-col"><ul>${leftLis}</ul></div>
            <div class="gear-col"><ul>${rightLis}</ul></div>
          </div>
        `
			);
		}

		app.appendChild(sec);
		hydrateInlineDice(sec);
	}

	// ---------- Mode B: Table ----------
	function renderModeTable() {
		const rows = lines.map((s) => s.trim()).filter(Boolean);
		const header = rows[0].split("|").map((s) => s.trim());
		let body = rows.slice(1);

		// Skills augmentation: when enabled, add Stat + Dice Pool columns automatically.
		const isSkillsSection = el && el.tagName === "SKILLS";
		const augmentSkills = !!modeSkillsTable && isSkillsSection;

		// Build characteristic values and skill→stat mapping if we are augmenting
		let ch = null;
		let skillToStat = null;
		if (augmentSkills) {
			ch = {
				Br: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Brawn")?.textContent || "0",
					10
				),
				Ag: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Agility")?.textContent || "0",
					10
				),
				Int: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Intellect")?.textContent || "0",
					10
				),
				Cun: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Cunning")?.textContent || "0",
					10
				),
				Will: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Willpower")?.textContent || "0",
					10
				),
				Pr: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Presence")?.textContent || "0",
					10
				),
			};
			const pairs = [
				["Astrogation", "Int"],
				["Athletics", "Br"],
				["Charm", "Pr"],
				["Coercion", "Will"],
				["Computers", "Int"],
				["Cool", "Pr"],
				["Coordination", "Ag"],
				["Deception", "Cun"],
				["Discipline", "Will"],
				["Leadership", "Pr"],
				["Mechanics", "Int"],
				["Medicine", "Int"],
				["Negotiation", "Pr"],
				["Perception", "Cun"],
				["Piloting (Planetary)", "Ag"],
				["Piloting (Space)", "Ag"],
				["Resilience", "Br"],
				["Skulduggery", "Cun"],
				["Stealth", "Ag"],
				["Streetwise", "Cun"],
				["Survival", "Cun"],
				["Vigilance", "Will"],
				["Brawl", "Br"],
				["Gunnery", "Ag"],
				["Melee", "Br"],
				["Ranged (Light)", "Ag"],
				["Ranged (Heavy)", "Ag"],
				["Knowledge (Core Worlds)", "Int"],
				["Knowledge (Education)", "Int"],
				["Knowledge (Lore)", "Int"],
				["Knowledge (Outer Rim)", "Int"],
				["Knowledge (Underworld)", "Int"],
				["Knowledge (Xenology)", "Int"],
			];
			skillToStat = Object.fromEntries(pairs);
		}

		// "_______" immediately after header → restore last-row border
		let withLastBorder = false;
		if (body.length && /^_+$/.test(body[0].replace(/\s+/g, ""))) {
			withLastBorder = true;
			body = body.slice(1);
		}
		const tblClass = withLastBorder ? "table table-with-last-row-border" : "table";

		// Identify dice columns by header
		const diceColIdx = header.reduce((acc, h, i) => {
			if (/^dice(\s*pool)?$/i.test(h)) acc.push(i);
			return acc;
		}, []);

		// If augmenting Skills, rewrite header and remember indices
		let idxSkill = -1,
			idxCareer = -1,
			idxRank = -1;
		if (augmentSkills) {
			idxSkill = header.findIndex((h) => /^skill$/i.test(h));
			idxCareer = header.findIndex((h) => /^career$/i.test(h));
			idxRank = header.findIndex((h) => /^rank$/i.test(h));
			if (idxSkill !== -1 && idxRank !== -1) {
				// Append Stat and Dice Pool at the END of the table
				header.push("Stat");
				header.push("Dice Pool");
				diceColIdx.length = 0;
				diceColIdx.push(header.length - 1); // Dice Pool is the last column
			}
		}

		const thead = `
        <thead>
          <tr>${header.map((h) => `<th>${md2html(h)}</th>`).join("")}</tr>
        </thead>
      `;

		const tbody = body
			.map((line) => {
				const cells = line.split("|").map((s) => s.trim());

				// For Skills: derive Stat and Dice Pool and inject into row
				if (augmentSkills && idxSkill !== -1 && idxRank !== -1) {
					const name = (cells[idxSkill] || "").trim();
					const statAbbr = (skillToStat && skillToStat[name]) || "";
					const statVal = statAbbr ? ch[statAbbr] || 0 : 0;
					const rankVal = parseInt(cells[idxRank] || "0", 10) || 0;
					// Correct rule: start with Ability = characteristic; replace up to N with Proficiency
					let abil = statVal;
					const prof = Math.min(rankVal, abil);
					abil = abil - prof;
					const parts = [];
					if (prof > 0) parts.push(`${prof} Proficiency`);
					if (abil > 0) parts.push(`${abil} Ability`);
					const diceText = parts.join(" + ");
					// Append derived columns at the end
					cells.push(statAbbr);
					cells.push(diceText);
				}
				while (cells.length < header.length) cells.push("");

				const tds = cells
					.map((val, i) => {
						// Dice icons column
						if (diceColIdx.includes(i)) {
							const td = document.createElement("td");
							td.appendChild(diceFromText(val));
							return td.outerHTML;
						}

						// Label + underscores → wrap in flex so fill expands
						if (/_{3,}/.test(val)) {
							const before = val
								.replace(/_{3,}.*/, "")
								.replace(/:\s*$/, "")
								.trim();
							return `<td><div class="li-row">${
								before ? `${md2html(before)}:` : ""
							}${writeInFill()}</div></td>`;
						}

						// Empty → small write-in
						if (!val) return `<td><span class="writein"></span></td>`;

						return `<td>${md2html(val)}</td>`;
					})
					.join("");

				return `<tr>${tds}</tr>`;
			})
			.join("");

		sec.insertAdjacentHTML(
			"beforeend",
			`
        <table class="${tblClass}">
          ${thead}
          <tbody>${tbody}</tbody>
        </table>
      `
		);

		// Show legend only when augmenting the Skills table
		if (augmentSkills) {
			const legend = document.createElement("div");
			legend.className = "legend";
			legend.appendChild(makeD12());
			legend.appendChild(document.createTextNode("Proficiency"));
			legend.appendChild(makeD8());
			legend.appendChild(document.createTextNode("Ability"));
			sec.appendChild(legend);
		}

		app.appendChild(sec);
		hydrateInlineDice(sec);
	}

	// ---------- Mode C: Plain markdown ----------
	function renderModePlainMarkdown() {
		const items = [];
		const blocks = [];
		for (const line of lines) {
			if (!line) {
				blocks.push(writeInBlock());
				continue;
			}
			// Plain-mode bullets require "* " at line start (don’t eat inline *emphasis*)
			const m = line.match(/^\s*\*\s+(.+)$/);
			if (m) {
				// Here we ALREADY consumed "* ", so do NOT eat a leading '*' in the content.
				items.push(`<li>${renderBulletCell(m[1], false)}</li>`);
			} else {
				blocks.push(`<p${pClass ? ` class="${pClass}"` : ""}>${md2html(line)}</p>`);
			}
		}

		if (items.length) sec.insertAdjacentHTML("beforeend", `<ul>${items.join("")}</ul>`);
		if (blocks.length) sec.insertAdjacentHTML("beforeend", blocks.join(""));
		app.appendChild(sec);
		hydrateInlineDice(sec);
	}

	// ---------- Mode selection ----------
	const first = lines.find((l) => l && l.trim().length) || "";
	const isTwoColBullets = /^\s*\*\s*.*\|/.test(first); // "* ... | ..." (space optional) → two columns
	const isTable = !isTwoColBullets && first.includes("|");

	if (isTwoColBullets) {
		renderModeTwoColumnBullettedList();
		return;
	}
	if (isTable) {
		renderModeTable();
		return;
	}
	renderModePlainMarkdown();
}

function renderCoverIfAny(headerEl) {
	try {
		const coverRaw = text(headerEl.querySelector(":scope > Cover"));
		if (!coverRaw) return;
		// Convert markdown image to placeholder span; only cid: sources are allowed by md2html
		const html = md2html(coverRaw);
		// Detect if we actually got an image placeholder
		const probe = document.createElement("div");
		probe.innerHTML = html;
		const hasImg = !!probe.querySelector(".img-ph");
		if (!hasImg) return;

		// Title (reuse Title unless intentionally underscored)
		const sourceTitleText = text(headerEl.querySelector(":scope > Title"));
		const titleText = /^_/.test(sourceTitleText)
			? "EotE – Character Sheet"
			: sourceTitleText || "EotE – Character Sheet";

		const sec = document.createElement("section");
		sec.className = "cover-page";
		// Keep a marker for caret sync if needed
		sec.dataset.section = "CoverPage";

		const h1 = document.createElement("h1");
		h1.innerHTML = md2html(titleText);
		sec.appendChild(h1);

		const imgWrap = document.createElement("div");
		imgWrap.className = "cover-image";
		imgWrap.innerHTML = html;
		sec.appendChild(imgWrap);

		app.appendChild(sec);
		hydrateInlineDice(sec); // also hydrates images
	} catch (_) {}
}

function renderHeader(el) {
	const head = document.createElement("header");
	head.className = "card";
	if (el && el.tagName) head.dataset.section = el.tagName;
	const h1 = document.createElement("h1");
	const sourceTitleText = text(el.querySelector(":scope > Title"));
	const titleText = /^_/.test(sourceTitleText) ? "EotE – Character Sheet" : sourceTitleText;
	h1.innerHTML = md2html(titleText);
	document.title = titleText;
	// If there's a Cover: image, render a dedicated cover page BEFORE the header card
	try {
		renderCoverIfAny(el);
	} catch (_) {}

	head.appendChild(h1);
	const sub = document.createElement("div");
	sub.className = "subhead";
	sub.appendChild(pill("Species", md2html(text(el.querySelector(":scope > Species")))));
	const career = md2html(text(el.querySelector(":scope > Career")));
	const spec = md2html(text(el.querySelector(":scope > Specialization")));
	sub.appendChild(pill("Career / Spec", `${career} → ${spec}`));
	head.appendChild(sub);
	app.appendChild(head);
}

function renderCharacteristics(el) {
	const sec = mkCard("Characteristics", el);
	const grid = document.createElement("div");
	grid.className = "grid";
	["Brawn", "Agility", "Intellect", "Cunning", "Willpower", "Presence"].forEach((k) => {
		const v = text(el.querySelector(":scope > " + k));
		const d = document.createElement("div");
		d.className = "pill";
		d.innerHTML = `<b>${k}</b>&nbsp;${v}`;
		grid.appendChild(d);
	});
	sec.appendChild(grid);
	app.appendChild(sec);
}

function renderDerived(el) {
	const sec = mkCard("Derived Stats", el);
	const kv = document.createElement("div");
	kv.className = "kv kv-grid";

	const num = (s, d = 0) => {
		const n = parseInt((s ?? "").toString().trim(), 10);
		return Number.isFinite(n) ? n : d;
	};
	const D = (sel) => text(el.querySelector(":scope > " + sel));

	// identify if this character is a droid
	const isDroid = text(document.querySelector("CharacterSheet > Header > Species")).trim().toLowerCase() === "droid";
	const woundsLabel = isDroid ? "Defects" : "Wounds";

	// pull from source
	const brawn = num(document.querySelector("CharacterSheet > Characteristics > Brawn")?.textContent, 0);
	const willpower = num(document.querySelector("CharacterSheet > Characteristics > Willpower")?.textContent, 0);
	// armor soak from Gear (+N soak)
	const gearText = text(document.querySelector("CharacterSheet > Gear"));
	const armorSoak = (gearText.match(/\+(\d+)\s*soak/gi) || [])
		.map((s) => num(s.replace(/[^0-9]/g, ""), 0))
		.reduce((a, b) => a + b, 0);
	// Dynamic totals: 10 + current stat + stable talent delta (and Soak base + delta)
	const deltas = window.__talentDeltas || { wound: 0, strain: 0, soak: 0 };
	const woundsBase = 10 + brawn;
	const strainBase = 10 + willpower;
	const woundsTotal = woundsBase + (deltas.wound || 0);
	const strainTotal = strainBase + (deltas.strain || 0);
	const soakBase = brawn + armorSoak;
	const soakTotal = soakBase + (deltas.soak || 0);
	const defR = num(D("DefenseRanged"), 0);
	const defM = num(D("DefenseMelee"), 0);

	// talent deltas by difference
	const soakTalent = Math.max(0, deltas.soak || 0);
	const woundTalent = Math.max(0, deltas.wound || 0);
	const strainTalent = Math.max(0, deltas.strain || 0);

	const writeInOf = (val) => `<span class="writein"></span> of <b>${val}</b>`;
	const deriv = (s) => (s ? ` <span class="muted">${s}</span>` : "");
	const add = (label, html, derivation = "") => {
		kv.insertAdjacentHTML(
			"beforeend",
			`
        <div class="kv-item">
          <span class="line"><b>${label}:</b> ${html}</span><br/>${deriv(derivation)}
        </div>
      `
		);
	};

	add(
		"Soak",
		`<b>${soakTotal}</b>`,
		`(Brawn ${brawn}${armorSoak ? ` + Armor ${armorSoak}` : ""}${soakTalent ? ` + Talent ${soakTalent}` : ""})`
	);

	add("Defense", `Ranged ${defR} / Melee ${defM}`);

	// label changes here if droid
	add(woundsLabel, writeInOf(woundsTotal), `(10 + Brawn ${brawn}${woundTalent ? ` + Talent ${woundTalent}` : ""})`);

	add(
		"Strain",
		writeInOf(strainTotal),
		`(10 + Willpower ${willpower}${strainTalent ? ` + Talent ${strainTalent}` : ""})`
	);

	sec.appendChild(kv);
	app.appendChild(sec);
}

function renderGear(el) {
	renderMarkdownSection("Gear", el, { injectCredits: true });
}
function renderWeapons(el) {
	renderMarkdownSection("Weapons", el);
}
function renderSkills(el) {
	renderMarkdownSection("Skills", el, { modeSkillsTable: true });
}
function renderCritical(el) {
	const isDroid = text(document.querySelector("CharacterSheet > Header > Species")).trim().toLowerCase() === "droid";
	const title = isDroid ? "Critical Defects" : "Critical Injuries";
	renderMarkdownSection(title, el);
}
function renderExperience(el) {
	renderMarkdownSection("Experience", el);
}

function renderAppearance(el) {
	renderMarkdownSection("Appearance", el);
}
function renderBackstory(el) {
	renderMarkdownSection("Backstory", el);
}
function renderPersonality(el) {
	renderMarkdownSection("Personality", el);
}
function renderCreed(el) {
	renderMarkdownSection("Creed", el, { pClass: "creed" });
}
function renderObligations(el) {
	renderMarkdownSection("Obligations", el);
}
function renderMotivations(el) {
	renderMarkdownSection("Motivations", el);
}
function renderNotes(el) {
	renderMarkdownSection("Notes", el);
}

// --- DISPATCH BY SOURCE ORDER (factored into a function) -------------------
function renderFromRoot(root) {
	// Clear previous render
	app.innerHTML = "";

	// Render in the exact source order
	const renderers = {
		HEADER: renderHeader,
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

	// --- Narrow "All Skills" card (unchanged except small cleanup hook) ---
	(function renderAllSkillsNarrow() {
		// characteristic values
		const ch = {
			Br: parseInt(document.querySelector("CharacterSheet > Characteristics > Brawn")?.textContent || "0", 10),
			Ag: parseInt(document.querySelector("CharacterSheet > Characteristics > Agility")?.textContent || "0", 10),
			Int: parseInt(
				document.querySelector("CharacterSheet > Characteristics > Intellect")?.textContent || "0",
				10
			),
			Cun: parseInt(document.querySelector("CharacterSheet > Characteristics > Cunning")?.textContent || "0", 10),
			Will: parseInt(
				document.querySelector("CharacterSheet > Characteristics > Willpower")?.textContent || "0",
				10
			),
			Pr: parseInt(document.querySelector("CharacterSheet > Characteristics > Presence")?.textContent || "0", 10),
		};

		// collect ranks from main Skills and track listed
		const rankMap = {};
		const listedSkills = new Set();

		const raw = (document.querySelector("CharacterSheet > Skills")?.textContent || "")
			.trim()
			.split("\n")
			.map((s) => s.trim())
			.filter(Boolean);
		raw.shift(); // header row
		raw.forEach((line) => {
			const [skill, , rank] = line.split("|").map((s) => s.trim());
			if (!skill) return;
			listedSkills.add(skill);
			rankMap[skill] = parseInt(rank || "0", 10) || 0;
		});

		const SKILLS = [
			["Astrogation", "Int"],
			["Athletics", "Br"],
			["Charm", "Pr"],
			["Coercion", "Will"],
			["Computers", "Int"],
			["Cool", "Pr"],
			["Coordination", "Ag"],
			["Deception", "Cun"],
			["Discipline", "Will"],
			["Leadership", "Pr"],
			["Mechanics", "Int"],
			["Medicine", "Int"],
			["Negotiation", "Pr"],
			["Perception", "Cun"],
			["Piloting (Planetary)", "Ag"],
			["Piloting (Space)", "Ag"],
			["Resilience", "Br"],
			["Skulduggery", "Cun"],
			["Stealth", "Ag"],
			["Streetwise", "Cun"],
			["Survival", "Cun"],
			["Vigilance", "Will"],
			["Brawl", "Br"],
			["Gunnery", "Ag"],
			["Melee", "Br"],
			["Ranged (Light)", "Ag"],
			["Ranged (Heavy)", "Ag"],
			["Knowledge (Core Worlds)", "Int"],
			["Knowledge (Education)", "Int"],
			["Knowledge (Lore)", "Int"],
			["Knowledge (Outer Rim)", "Int"],
			["Knowledge (Underworld)", "Int"],
			["Knowledge (Xenology)", "Int"],
		];

		function makeD12() {
			const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
			svg.setAttribute("class", "dicon");
			svg.setAttribute("viewBox", "98.360413 141.49779 14.5 15.195");
			const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
			p.setAttribute(
				"style",
				"fill:none;stroke:#000;stroke-width:0.4;stroke-linejoin:miter;stroke-miterlimit:10"
			);
			p.setAttribute(
				"d",
				"M 98.860324,146.90205 101.1607,147.64949 M 101.43863,154.83726 102.86034,152.88044 M 109.78219,154.83726 108.36048,152.88044 M 112.36049,146.90205 110.06012,147.64949 M 105.61041,141.99783 V 144.41659 M 105.61041,144.41659 110.06012,147.64949 108.36048,152.88044 H 102.86034 L 101.1607,147.64949 Z M 105.61041,141.99783 109.78219,143.35332 112.3605,146.90205 V 151.28853 L 109.78219,154.83726 105.61041,156.19275 101.43863,154.83726 98.860326,151.28853 V 146.90205 L 101.43863,143.35332 Z"
			);
			svg.appendChild(p);
			return svg;
		}
		function makeD8() {
			const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
			svg.setAttribute("class", "dicon");
			svg.setAttribute("viewBox", "106.77828 100.39321 15.317001 19.121");
			const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
			p.setAttribute(
				"style",
				"fill:none;stroke:#000;stroke-width:0.4;stroke-linejoin:bevel;stroke-miterlimit:10"
			);
			p.setAttribute(
				"d",
				"M 114.58013,100.98607 114.45658,115.07095 114.21931,118.89463 M 107.40265,111.08548 114.20309,119.01417 121.43332,111.03616 M 114.5801,100.89325 107.34267,111.04047 114.47803,115.16629 121.48462,110.99256 Z"
			);
			svg.appendChild(p);
			return svg;
		}
		function diceFromCounts(prof, abil) {
			const span = document.createElement("span");
			span.className = "dice";
			for (let i = 0; i < prof; i++) span.appendChild(makeD12());
			if (prof && abil) {
				const plus = document.createElement("span");
				plus.className = "dice-plus";
				plus.textContent = "+";
				span.appendChild(plus);
			}
			for (let i = 0; i < abil; i++) span.appendChild(makeD8());
			return span;
		}

		const rowsHTML = SKILLS.filter(([name]) => !listedSkills.has(name))
			.map(([name, stat]) => {
				const rank = rankMap[name] || 0;
				const charVal = ch[stat] || 0;
				// Correct rule: Ability starts at characteristic; replace up to rank with Proficiency
				let abil = charVal;
				const prof = Math.min(rank, abil);
				abil = abil - prof;
				const tr = document.createElement("tr");
				tr.innerHTML = `<td>${name} <span class="muted">(${stat})</span></td><td></td>`;
				tr.lastChild.appendChild(diceFromCounts(prof, abil));
				return tr.outerHTML;
			})
			.join("");

		function makeNarrowSection() {
			const s = document.createElement("section");
			s.className = "card card-narrow";
			s.innerHTML = `
          <table class="table-narrow">
            <thead><tr><th>Skill</th><th>Dice Pool</th></tr></thead>
            <tbody>${rowsHTML}</tbody>
          </table>
        `;
			s.style.breakInside = "avoid";
			s.style.pageBreakInside = "avoid";
			return s;
		}

		const duo = document.createElement("div");
		duo.className = "inlay-duo";
		const left = makeNarrowSection();
		left.classList.add("left");
		const right = makeNarrowSection();
		right.classList.add("right");
		duo.appendChild(left);
		duo.appendChild(right);

		const fit = document.createElement("div");
		fit.className = "inlay-fit";
		fit.style.breakInside = "avoid";
		fit.style.pageBreakInside = "avoid";
		fit.appendChild(duo);
		app.appendChild(fit);

		// ===== PRE-LAYOUT FIT (with a replaceable resize listener) =====
		(function calibrateAndFit() {
			// cleanup previous listener if any
			if (window.__inlayRecompute) {
				window.removeEventListener("resize", window.__inlayRecompute);
				window.__inlayRecompute = null;
			}

			const pxPerMm = (() => {
				const probe = document.createElement("div");
				probe.style.position = "absolute";
				probe.style.left = "-10000mm";
				probe.style.top = "-10000mm";
				probe.style.width = "100mm";
				probe.style.height = "100mm";
				document.body.appendChild(probe);
				const px = probe.getBoundingClientRect().height / 100;
				probe.remove();
				return px;
			})();

			function numVar(rootCS, name, fallback) {
				const raw = rootCS.getPropertyValue(name).trim();
				const n = parseFloat(raw);
				return Number.isFinite(n) ? n : fallback;
			}

			function printablePx() {
				const cs = getComputedStyle(document.documentElement);
				const pageMarginMM = numVar(cs, "--page-margin", 7);
				const PAGE_HEIGHT_MM = 297;
				const safetyMM = 3;
				const printableMM = Math.max(0, PAGE_HEIGHT_MM - 2 * pageMarginMM - safetyMM);
				return printableMM * pxPerMm;
			}

			function setCardFontPercent(pct) {
				const val = pct + "%";
				left.style.fontSize = val;
				right.style.fontSize = val;
			}

			function recompute() {
				const rootCS = getComputedStyle(document.documentElement);
				const baseUiScale = numVar(rootCS, "--ui-scale", 1);

				fit.style.removeProperty("--ui-scale");
				setCardFontPercent(80);

				void duo.offsetHeight;
				const naturalPx = duo.getBoundingClientRect().height;
				const targetPx = printablePx();

				const need = naturalPx > 0 ? targetPx / naturalPx : 1;
				const shrink = Math.min(1, need * 0.995);
				const finalUiScale = baseUiScale * shrink;
				fit.style.setProperty("--ui-scale", String(finalUiScale));

				void duo.offsetHeight;
				let h = duo.getBoundingClientRect().height;
				if (h <= targetPx) return;

				const MIN_PCT = 55;
				const STEP = 2;
				let pct = 78;

				while (pct >= MIN_PCT) {
					setCardFontPercent(pct);
					void duo.offsetHeight;
					h = duo.getBoundingClientRect().height;
					if (h <= targetPx) return;
					pct -= STEP;
				}
				setCardFontPercent(MIN_PCT);
			}

			// save listener ref so we can remove it on next render
			window.__inlayRecompute = recompute;

			recompute();
			window.addEventListener("resize", window.__inlayRecompute);
			if (document.fonts && document.fonts.ready) {
				document.fonts.ready.then(() => window.__inlayRecompute && window.__inlayRecompute());
			}
		})();
	})();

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
function simulatePagination() {
	try {
		if (!window.matchMedia || !window.matchMedia("screen").matches) return;
		const app = document.getElementById("app");
		if (!app) return;

		// If already paginated, unwrap to raw items so we can repack cleanly
		const first = app.firstElementChild;
		if (first && first.classList.contains("pages")) {
			const priorPages = first;
			const items = Array.from(priorPages.querySelectorAll(":scope > .page > .page__inner > *"));
			app.innerHTML = "";
			for (const n of items) app.appendChild(n);
		}

		// Collect items to paginate (element children only)
		const items = Array.from(app.children).filter((n) => n.nodeType === 1);
		if (!items.length) return;

		// Build pages wrapper
		const pages = document.createElement("div");
		pages.className = "pages";
		app.innerHTML = "";
		app.appendChild(pages);

		function newPage() {
			const p = document.createElement("div");
			p.className = "page";
			const inner = document.createElement("div");
			inner.className = "page__inner";
			p.appendChild(inner);
			pages.appendChild(p);
			return inner;
		}

		let inner = newPage();
		// Allow a tiny bottom "slop" so borderline cards that print on the same page
		// don't get kicked to the next simulated page due to px rounding.
		const TOL = 2; // px

		for (const node of items) {
			inner.appendChild(node);
			// If it overflows, move to a new page and place there
			const overflow = inner.scrollHeight - inner.clientHeight;
			if (overflow > TOL) {
				// Move node to a new page and remove the now-empty page if applicable
				inner.removeChild(node);
				const prevInner = inner;
				inner = newPage();
				inner.appendChild(node);
				if (prevInner.childElementCount === 0) {
					const emptyPage = prevInner.parentElement;
					if (emptyPage && emptyPage.parentElement === pages) {
						pages.removeChild(emptyPage);
					}
				}
			}
		}

		// Bind (once) to update pages on resize/font load
		if (!window.__pagesResizeBound) {
			window.__pagesResizeBound = true;
			window.addEventListener("resize", () => {
				// Debounce with rAF to align with layout
				if (window.__pagesRaf) cancelAnimationFrame(window.__pagesRaf);
				window.__pagesRaf = requestAnimationFrame(() => {
					window.__pagesRaf = null;
					simulatePagination();
				});
			});
			if (document.fonts && document.fonts.ready) {
				document.fonts.ready.then(() => simulatePagination());
			}
		}
	} catch (e) {
		console.warn("[pages] simulatePagination failed:", e);
	}
}

// ===== Custom Syntax (XML ↔︎ fenced `markdown`) ============================
// FORMAT SUMMARY (as specified, without fencing)
// 1) Section headers: <Tag> → "# Tag" ; "<Weapons notitle>" → "# _Weapons"
// 2) Field/value:     <Species>Droid</Species> → "Species: Droid"
// 3) Lists/tables:    Verbatim (no re-markdowning)
// 4) Forced blank:    empty lines → "____"
// 5) No fencing:      DO NOT wrap in code fences
// 6) Verbatim rule:   copy text verbatim except blank-line ↔︎ "____" and "_Header" for notitle

// Preserve original tag casing via a canonical map (HTML parsing loses it).
// Covers all sections/fields used in this sheet.
const CANON_SECTIONS = {
	CHARACTERSHEET: "CharacterSheet",
	HEADER: "Header",
	CHARACTERISTICS: "Characteristics",
	DERIVED: "Derived",
	GEAR: "Gear",
	WEAPONS: "Weapons",
	SKILLS: "Skills",
	CRITICAL: "Critical",
	EXPERIENCE: "Experience",
	APPEARANCE: "Appearance",
	BACKSTORY: "Backstory",
	PERSONALITY: "Personality",
	CREED: "Creed",
	OBLIGATIONS: "Obligations",
	MOTIVATIONS: "Motivations",
	NOTES: "Notes",
};
const CANON_FIELDS = {
	HEADER: {
		TITLE: "Title",
		SPECIES: "Species",
		CAREER: "Career",
		SPECIALIZATION: "Specialization",
		COVER: "Cover",
	},
	CHARACTERISTICS: {
		BRAWN: "Brawn",
		AGILITY: "Agility",
		INTELLECT: "Intellect",
		CUNNING: "Cunning",
		WILLPOWER: "Willpower",
		PRESENCE: "Presence",
	},
	DERIVED: {
		SOAK: "Soak",
		WOUNDS: "Wounds",
		STRAIN: "Strain",
		DEFENSERANGED: "DefenseRanged",
		DEFENSEMELEE: "DefenseMelee",
	},
};
const caseOfSection = (nameU) => CANON_SECTIONS[nameU] || nameU;
const caseOfField = (secU, fieldU) => (CANON_FIELDS[secU] && CANON_FIELDS[secU][fieldU]) || fieldU;
// Sections that are strictly Key: Value; all others are markdown-like.
const KV_SECTIONS = new Set(["HEADER", "CHARACTERISTICS", "DERIVED"]);

function xmlEscape(s) {
	return String(s).replace(/[&<>"]/g, (ch) =>
		ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : "&quot;"
	);
}

// Turn a <CharacterSheet> element into fenced custom markdown per rules.
function xmlToCustomMarkdown(rootEl) {
	if (!rootEl) return "";
	const out = [];
	[...rootEl.children].forEach((secEl) => {
		const tagU = secEl.tagName.toUpperCase();
		const tagCase = caseOfSection(tagU);
		const notitle = secEl.hasAttribute("notitle");
		out.push(`# ${notitle ? "_" : ""}${tagCase}`);
		const isKV = KV_SECTIONS.has(tagU);
		if (!isKV) {
			// Emit verbatim text content lines with structural cleanup:
			// - Uniformly dedent by minimal indent across non-empty lines
			// - Drop at most ONE leading and ONE trailing structural empty line
			// - Every remaining empty line is intentional → "____"
			const raw = (secEl.textContent || "").replace(/\r/g, "");
			let lines = raw.split("\n");

			// Compute minimal indent across non-empty lines
			let minIndent = Infinity;
			for (const l of lines) {
				if (/\S/.test(l)) {
					const m = l.match(/^[ \t]*/)[0];
					minIndent = Math.min(minIndent, m.length);
				}
			}
			if (!Number.isFinite(minIndent)) minIndent = 0;
			if (minIndent > 0) {
				const reIndent = new RegExp(`^[ \\t]{0,${minIndent}}`);
				lines = lines.map((l) => l.replace(reIndent, ""));
			}

			// Drop at most one structural empty at start and end (if present)
			const hasLeadingStructural = lines.length > 0 && lines[0].trim() === "";
			const hasTrailingStructural = lines.length > 0 && lines[lines.length - 1].trim() === "";
			const startIdx = hasLeadingStructural ? 1 : 0;
			const endCut = hasTrailingStructural ? 1 : 0; // number of lines to drop from end
			const core = lines.slice(startIdx, lines.length - endCut);

			// Now: every remaining empty line is intentional → "____"
			core.forEach((line) => {
				// Preserve exact spacing inside non-empty lines (no trimming)
				if (line.trim().length === 0) {
					out.push("____");
				} else {
					out.push(line);
				}
			});
		} else {
			// KV section: output each element child as "Key: Value" in DOM order (verbatim value)
			[...secEl.children].forEach((child) => {
				// Only serialize direct element children; ignore stray text nodes
				const keyU = child.tagName.toUpperCase();
				const keyCase = caseOfField(tagU, keyU) || keyU;
				out.push(`${keyCase}: ${child.textContent}`);
			});
			// Do not attempt to serialize non-element content in KV sections.
		}
		// Add a separating blank after each section (real empty line in editor, not "____")
		out.push("");
	});
	// Return unfenced content
	return out.join("\n").replace(/\n+$/, "\n");
}

// Parse fenced custom markdown back into XML (innerHTML for <CharacterSheet>)
function customMarkdownToXml(fencedText) {
	if (!fencedText) return "";
	// Extract fenced body if present
	let body = fencedText;
	const fenceMatch = body.match(/^```(?:markdown)?\s*\n([\s\S]*?)\n```$/);
	if (fenceMatch) body = fenceMatch[1];
	// Normalize CRLF
	body = body.replace(/\r/g, "");
	const lines = body.split("\n");

	const sections = [];
	let current = null;
	function pushCurrent() {
		if (!current) return;
		// Decide representation based on section type:
		// - KV sections → parse "Key: Value" lines into child tags
		// - Others     → verbatim text with "____" → blank lines
		const content = current.lines;
		const secU = current.name.toUpperCase();
		const secCase = caseOfSection(secU);
		const notitleAttr = current.notitle ? " notitle" : "";
		const isKV = KV_SECTIONS.has(secU);
		if (isKV) {
			// Parse only "Key: Value" lines; ignore blanks/others
			const kvPairs = [];
			for (const l of content) {
				const m = l.match(/^([^:\n]+):\s*(.*)$/);
				if (!m) continue;
				kvPairs.push([m[1], m[2]]);
			}
			const inner = kvPairs
				.map(([k, v]) => {
					const kU = k.toUpperCase().trim();
					const kCase = caseOfField(secU, kU) || k.trim();
					return `<${kCase}>${xmlEscape(v)}</${kCase}>`;
				})
				.join("");
			// If no pairs, still emit empty section
			if (inner) {
				sections.push(`<${secCase}${notitleAttr}>\n${inner}\n</${secCase}>`);
			} else {
				sections.push(`<${secCase}${notitleAttr}>\n</${secCase}>`);
			}
		} else {
			// Convert "____" back to actual blank lines; leave other lines verbatim
			// BUT: ignore plain empty separator lines that sit before/after content,
			// and drop any remaining real-empty lines entirely (only '____' counts).
			let body = content.slice();
			// === Special handling: strip augmented trailing columns in Skills ===
			if (secU === "SKILLS") {
				// We will detect a pipe table and, if the trailing header cells are
				// 'Stat' and/or 'Dice Pool', drop those trailing columns from all rows.
				const hasPipe = body.some((l) => l.includes("|"));
				if (hasPipe) {
					// Extract only the non-empty table lines (keep original order)
					const tableLines = body.filter((l) => l.trim() !== "");
					// Find header (first line containing '|')
					const hIdx = tableLines.findIndex((l) => l.includes("|"));
					if (hIdx !== -1) {
						const headerLine = tableLines[hIdx];
						const headerCells = headerLine.split("|").map((s) => s.trim());
						// Determine how many trailing cols to strip (case-insensitive)
						let stripCount = 0;
						const last = headerCells[headerCells.length - 1] || "";
						const last2 = headerCells[headerCells.length - 2] || "";
						const isDice = /^dice\s*pool$/i.test(last);
						const isStat = /^stat$/i.test(isDice ? last2 : last);
						if (isDice) stripCount++;
						if (isStat) stripCount++;
						if (stripCount > 0) {
							// Build a mapping of original line → stripped line for table lines
							const stripOneLine = (line) => {
								if (!line.includes("|")) return line;
								const cells = line.split("|").map((s) => s.trim());
								// Only strip if this row has at least stripCount extra cells
								const newCells = cells.slice(0, Math.max(0, cells.length - stripCount));
								return newCells.join(" | ");
							};
							// Replace only the lines within body that are table lines with stripped versions.
							// We reconstruct body by mapping each original line: if it's part of the table,
							// transform; otherwise leave as-is.
							let seenTableCount = 0;
							body = body.map((origLine) => {
								if (!origLine.includes("|")) return origLine;
								// Determine if this is a table line relative to the first header
								// We treat any line with '|' after the header as part of the table.
								return stripOneLine(origLine);
							});
						}
					}
				}
			}
			// Trim leading/trailing real-empty lines
			while (body.length && body[0].trim() === "") body.shift();
			while (body.length && body[body.length - 1].trim() === "") body.pop();
			// Remove any internal real-empty lines; only '____' denotes intentional blanks
			body = body.filter((l) => l.trim() !== "");
			// Now map '____' to real blank lines; keep other lines verbatim
			const restored = body.map((l) => (l.trim() === "____" ? "" : l)).join("\n");
			sections.push(`<${secCase}${notitleAttr}>\n${xmlEscape(restored)}\n</${secCase}>`);
		}
		current = null;
	}

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const h = line.match(/^#\s+(_)?([A-Za-z][A-Za-z0-9_-]*)\s*$/);
		if (h) {
			pushCurrent();
			current = { name: h[2], notitle: !!h[1], lines: [] };
			continue;
		}
		if (!current) {
			// Ignore preamble noise before first section
			continue;
		}
		current.lines.push(line);
	}
	pushCurrent();
	return sections.join("\n\n");
}

// ===== Editor caret → section detection & scroll ===========================
// Gate scroll sync until user interacts / explicit events.
let __allowCaretSync = false;
function currentEditorSectionName(text, caretPos) {
	try {
		// consider text up to caret; find last header line before caret
		const upTo = text.slice(0, caretPos);
		const lines = upTo.split("\n");
		for (let i = lines.length - 1; i >= 0; i--) {
			const line = lines[i];
			const m = line && line.match(/^#\s+_?([A-Za-z][A-Za-z0-9_-]*)\s*$/);
			if (m) {
				const nameU = (m[1] || "").toUpperCase();
				// Map to canonical case using existing helper
				const cased = typeof caseOfSection === "function" ? caseOfSection(nameU) : m[1];
				return cased || null;
			}
		}
		return null;
	} catch (e) {
		return null;
	}
}
function scrollRenderedSectionIntoView(secCase) {
	if (!secCase) return;
	try {
		// Cards/sections are tagged with data-section, historically using UPPERCASE tagName.
		// Try canonical case first, then UPPERCASE, then lowercase for robustness.
		let target = app.querySelector(`[data-section="${secCase}"]`);
		if (!target) {
			const up = secCase.toUpperCase();
			target = app.querySelector(`[data-section="${up}"]`);
		}
		if (!target) {
			const lo = secCase.toLowerCase();
			target = app.querySelector(`[data-section="${lo}"]`);
		}
		if (target) {
			target.scrollIntoView({ block: "nearest", behavior: "smooth" });
		}
	} catch (e) {
		/* no-op */
	}
}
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

// ===== URL hash persistence helpers (base64url of editor text) ============
// (augmented below with optional deflate-based compact form)
function toBase64UrlUtf8(str) {
	try {
		const enc = new TextEncoder().encode(str);
		// Convert bytes → binary string in chunks to avoid call stack blowups
		let bin = "";
		const CHUNK = 0x8000;
		for (let i = 0; i < enc.length; i += CHUNK) {
			bin += String.fromCharCode.apply(null, enc.subarray(i, i + CHUNK));
		}
		const b64 = btoa(bin);
		return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
	} catch (e) {
		console.warn("[hash] Failed to encode to base64url:", e);
		return "";
	}
}
function fromBase64UrlUtf8(b64url) {
	try {
		const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
		const padLen = (4 - (b64.length % 4)) % 4;
		const padded = b64 + (padLen ? "=".repeat(padLen) : "");
		const bin = atob(padded);
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) {
			bytes[i] = bin.charCodeAt(i);
		}
		return new TextDecoder().decode(bytes);
	} catch (e) {
		console.warn("[hash] Failed to decode base64url:", e);
		return null;
	}
}
// --- Compression helpers (deflate-raw) with graceful fallback -------------
function bytesToBase64Url(bytes) {
	let bin = "";
	const CHUNK = 0x8000;
	for (let i = 0; i < bytes.length; i += CHUNK) {
		bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
	}
	return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function base64UrlToBytes(b64url) {
	const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
	const padLen = (4 - (b64.length % 4)) % 4;
	const padded = b64 + (padLen ? "=".repeat(padLen) : "");
	const bin = atob(padded);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}
function compressionAvailable() {
	return typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";
}
async function deflateToBase64Url(str) {
	try {
		const enc = new TextEncoder().encode(str);
		const cs = new CompressionStream("deflate");
		const ab = await new Response(new Blob([enc]).stream().pipeThrough(cs)).arrayBuffer();
		return bytesToBase64Url(new Uint8Array(ab));
	} catch (e) {
		console.error(e);
		return "";
	}
}
async function inflateFromBase64Url(b64url) {
	const bytes = base64UrlToBytes(b64url);
	const ds = new DecompressionStream("deflate");
	const ab = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
	return new TextDecoder().decode(new Uint8Array(ab));
}
// --- Dev helper: expose decoded-hash dumper --------------------------------
// Prints the editor text represented by location.hash to the console.
// Supports both plain base64url and deflate ('z:') forms.
async function __decodeCurrentHash() {
	try {
		const raw = (location.hash || "").replace(/^#/, "");
		if (!raw) return null;
		if (/^z:/.test(raw)) {
			if (compressionAvailable()) {
				try {
					return await inflateFromBase64Url(raw.slice(2));
				} catch (_) {
					return null;
				}
			} else {
				return null;
			}
		}
		return fromBase64UrlUtf8(raw);
	} catch (_) {
		return null;
	}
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
function updateHashFromEditor(editorText) {
	(async () => {
		const base = location.pathname + location.search;
		if (!editorText) {
			const url = base;
			try {
				history.replaceState(null, "", url);
			} catch (e) {
				try {
					location.hash = "";
				} catch (_) {
					/* no-op */
				}
			}
			return;
		}
		let encodedPlain = "";
		try {
			encodedPlain = toBase64UrlUtf8(editorText);
		} catch (_) {}
		let choose = encodedPlain;
		if (compressionAvailable()) {
			try {
				const encZ = await deflateToBase64Url(editorText);
				if (encZ && "z:".length + encZ.length < encodedPlain.length) {
					choose = "z:" + encZ;
				}
			} catch (_) {
				/* fallback to plain */
			}
		}
		const url = base + "#" + choose;
		try {
			history.replaceState(null, "", url);
		} catch (e) {
			console.warn("[hash] replaceState failed; falling back to location.hash:", e);
			try {
				location.hash = choose;
			} catch (e2) {
				console.warn("[hash] Failed to set location.hash:", e2);
			}
		}
	})();
}
function tryLoadFromHashIntoEditor(textarea) {
	const rawFull = (location.hash || "").replace(/^#/, "");
	if (!rawFull) return false;
	if (/^z:/.test(rawFull)) {
		const payload = rawFull.slice(2);
		if (compressionAvailable()) {
			(async () => {
				try {
					const text = await inflateFromBase64Url(payload);
					textarea.value = text;
					setEditorCaretToStart();
					doRenderFromEditor();
				} catch (e) {
					console.warn("[hash] Failed to inflate compressed hash; leaving defaults intact.", e);
				}
			})();
			return true;
		} else {
			console.warn("[hash] Compressed hash present but CompressionStream unsupported; leaving defaults intact.");
			return false;
		}
	}
	const decoded = fromBase64UrlUtf8(rawFull);
	if (decoded == null) {
		console.warn("[hash] Hash present but could not be decoded; leaving defaults intact.");
		return false;
	}
	textarea.value = decoded;
	return true;
}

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
		// Only on successful render do we persist to hash
		updateHashFromEditor(ta.value);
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
					ta.value = text;
					setEditorCaretToStart();
					__allowCaretSync = true; // user-triggered navigation: allow scroll sync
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
	ta.value = decoded;
	__allowCaretSync = true; // user-triggered navigation: allow scroll sync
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

// IndexedDB helpers
const DB_NAME = "eote-images";
const STORE = "images";
const SOFT_LIMIT_BYTES = 10 * 1024 * 1024; // 10 MB
function openDB() {
	const g = window;
	if (g.__eoteDbPromise) return g.__eoteDbPromise;
	// Avoid TDZ by not touching top-level consts here; use fallbacks.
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
	// Avoid TDZ by not touching top-level consts here; use fallbacks.
	const STORE_NAME = window.__EOTE_STORE_NAME || "images";
	return openDB().then((db) => db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
}
async function getAllImages() {
	const store = await tx("readonly");
	return new Promise((resolve, reject) => {
		const r = store.getAll();
		r.onsuccess = () => resolve(r.result || []);
		r.onerror = () => reject(r.error);
	});
}
async function getImage(id) {
	const store = await tx("readonly");
	return new Promise((resolve, reject) => {
		const r = store.get(id);
		r.onsuccess = () => resolve(r.result || null);
		r.onerror = () => reject(r.error);
	});
}
async function putImage(rec) {
	const store = await tx("readwrite");
	return new Promise((resolve, reject) => {
		const r = store.put(rec);
		r.onsuccess = () => resolve(true);
		r.onerror = () => reject(r.error);
	});
}
async function deleteImage(id) {
	const store = await tx("readwrite");
	return new Promise((resolve, reject) => {
		const r = store.delete(id);
		r.onsuccess = () => resolve(true);
		r.onerror = () => reject(r.error);
	});
}

// Utilities
async function sha256HexOfBlob(blob) {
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
async function makeThumb(blob) {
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
function bytesToHuman(n) {
	if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
	if (n >= 1024) return (n / 1024).toFixed(1) + " KB";
	return n + " B";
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
async function touchLastUsed(id) {
	const rec = await getImage(id);
	if (!rec) return;
	rec.lastUsed = Date.now();
	await putImage(rec);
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
		const markerHeader = "# _CidMap";
		const line = `cid:sha256-${hex}:${url}`;
		const v = ta.value || "";
		if (!v.includes(markerHeader)) {
			ta.value = v.replace(/\s*$/, "\n") + `${markerHeader}\n${line}\n`;
		} else {
			// Avoid duplicates
			const re = new RegExp(`^\\s*cid:sha256-${hex}\\s*:\\s*.+$`, "mi");
			if (!re.test(v)) {
				ta.value = v.replace(markerHeader, `${markerHeader}\n${line}`);
			}
		}
		updateHashFromEditor(ta.value);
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

// ===== Preload cidmap CIDs before the very first render ====================
// Parse all "cid:sha256-<hex>:<https-url>" lines from editor text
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
// Ensure all cidmap CIDs exist locally (uses existing ensureCidFromLink/getImage)
async function preloadCidmapFromText(editorText) {
	try {
		const entries = parseCidMapEntries(editorText);
		if (!entries.length) return;
		for (const { hex } of entries) {
			try {
				const have = await getImage(hex);
				if (!have) {
					// ensureCidFromLink() will consult editor text for the original URL
					await ensureCidFromLink(hex);
				}
			} catch (e) {
				console.warn("[cidmap] prefetch failed for", hex, e);
			}
		}
	} catch (e) {
		console.warn("[cidmap] preloadCidmapFromText failed:", e);
	}
}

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
		// Use hash text → ensure local CIDs, then render from editor
		ta.value = textFromHash;
		setEditorCaretToStart();
		await preloadCidmapFromText(ta.value);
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
