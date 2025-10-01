// ===== Custom Syntax (XML ↔︎ fenced `markdown`) + DOM/hash helpers =========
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
	'S KILLS': "Skills", // safety in case of weird parsing (kept identical logic)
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
export const caseOfSection = (nameU) => CANON_SECTIONS[nameU] || nameU;
const caseOfField = (secU, fieldU) => (CANON_FIELDS[secU] && CANON_FIELDS[secU][fieldU]) || fieldU;
// Sections that are strictly Key: Value; all others are markdown-like.
const KV_SECTIONS = new Set(["HEADER", "CHARACTERISTICS", "DERIVED"]);

function xmlEscape(s) {
	return String(s).replace(/[&<>"]/g, (ch) =>
		ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : "&quot;"
	);
}

// ----- DOM helpers for <CidMap> / <Meta> (verbatim) ------------------------
export function ensureCidMap(rootEl) {
	if (!rootEl) return null;
	let el = Array.from(rootEl.children).find((c) => c.tagName.toUpperCase() === "CIDMAP");
	if (!el) {
		el = document.createElement("CidMap");
		rootEl.appendChild(el);
	}
	return el;
}
export function ensureMeta(rootEl) {
	if (!rootEl) return null;
	let el = Array.from(rootEl.children).find((c) => c.tagName.toUpperCase() === "META");
	if (!el) {
		el = document.createElement("Meta");
		rootEl.appendChild(el);
	}
	return el;
}
export function readCidMapText(rootEl) {
	try {
		const el = Array.from(rootEl.children).find((c) => c.tagName.toUpperCase() === "CIDMAP");
		return el ? (el.textContent || "").replace(/\r/g, "") : "";
	} catch (_) {
		return "";
	}
}
export function writeCidMapText(rootEl, text) {
	const el = ensureCidMap(rootEl);
	if (!el) return;
	// verbatim write
	el.textContent = String(text || "").replace(/\r/g, "");
}
export function readMetaText(rootEl) {
	try {
		const el = Array.from(rootEl.children).find((c) => c.tagName.toUpperCase() === "META");
		return el ? (el.textContent || "").replace(/\r/g, "") : "";
	} catch (_) {
		return "";
	}
}
export function writeMetaText(rootEl, text) {
	const el = ensureMeta(rootEl);
	if (!el) return;
	el.textContent = String(text || "").replace(/\r/g, "");
}

// Turn a <CharacterSheet> element into fenced custom markdown per rules.
export function xmlToCustomMarkdown(rootEl) {
	if (!rootEl) return "";
	const out = [];
        [...rootEl.children].forEach((secEl) => {
                // Never expose Meta or CidMap in the editor
                const tU = secEl.tagName.toUpperCase();
                if (tU === "META" || tU === "CIDMAP") return;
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
export function customMarkdownToXml(fencedText) {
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
        let ignore = false; // ignore sections like _CidMap / _Meta
	function pushCurrent() {
                if (!current) return;
                if (ignore) {
                        current = null;
                        ignore = false;
                        return;
                }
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
							const stripOneLine = (line) => {
								if (!line.includes("|")) return line;
								const cells = line.split("|").map((s) => s.trim());
								const newCells = cells.slice(0, Math.max(0, cells.length - stripCount));
								return newCells.join(" | ");
							};
							body = body.map((origLine) => {
								if (!origLine.includes("|")) return origLine;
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
                        const name = h[2] || "";
                        const nameU = name.toUpperCase();
                        // Ignore special non-editor sections entirely
                        if (nameU === "CIDMAP" || nameU === "META") {
                                current = { name, notitle: !!h[1], lines: [] };
                                ignore = true;
                                continue;
                        }
                        current = { name, notitle: !!h[1], lines: [] };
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

// ----- Hash payload ⇄ DOM (centralized) -----------------------------------
function splitHashPayload(fullText) {
	const src = String(fullText || "").replace(/\r/g, "");
	const lines = src.split("\n");
	let bodyLines = [];
	let cidLines = null;
	let metaLines = null;
	let cur = [];
	let mode = "body";
	function flush() {
		if (mode === "body") bodyLines = cur.slice();
		if (mode === "cid") cidLines = cur.slice();
		if (mode === "meta") metaLines = cur.slice();
		cur = [];
	}
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const h = line.match(/^#\s+(_)?([A-Za-z][A-Za-z0-9_-]*)\s*$/);
		if (h) {
			const nameU = (h[2] || "").toUpperCase();
			if (nameU === "CIDMAP") {
				flush();
				mode = "cid";
				continue;
			}
			if (nameU === "META") {
				flush();
				mode = "meta";
				continue;
			}
		}
		cur.push(line);
	}
	flush();
	// Trim trailing blank lines in blocks (verbatim content otherwise)
	function trimTrailingEmpty(arr) {
		if (!arr) return arr;
		let a = arr.slice();
		while (a.length && a[a.length - 1].trim() === "") a.pop();
		return a;
	}
	return {
		body: (bodyLines || []).join("\n").replace(/\n+$/, ""),
		cidmap: ((trimTrailingEmpty(cidLines) || []).join("\n")),
		meta: ((trimTrailingEmpty(metaLines) || []).join("\n")),
	};
}

function replaceContentSections(rootEl, newInnerXml) {
	// Remove all children except <CidMap> and <Meta>, then append parsed content
	const keep = [];
	for (const c of Array.from(rootEl.children)) {
		const t = c.tagName.toUpperCase();
		if (t === "CIDMAP" || t === "META") {
			keep.push(c);
		}
	}
	// Clear all
	while (rootEl.firstChild) rootEl.removeChild(rootEl.firstChild);
	// Append parsed content
	const tmp = document.createElement("div");
	tmp.innerHTML = String(newInnerXml || "");
	for (const n of Array.from(tmp.childNodes)) {
		if (n.nodeType === 1 /* element */) rootEl.appendChild(n);
	}
	// Re-append kept nodes at the end
	for (const k of keep) rootEl.appendChild(k);
}

// Apply a full hash payload (editor body + optional _CidMap + optional _Meta) into DOM.
export function applyHashPayloadToDom(rootEl, fullText) {
	if (!rootEl) return;
	const { body, cidmap, meta } = splitHashPayload(fullText);
	// 1) Convert editor body → XML and replace content sections
	const inner = customMarkdownToXml(body);
	replaceContentSections(rootEl, inner);
	// 2) CidMap verbatim (preserve if missing in hash)
	if (cidmap != null && cidmap !== "") {
		writeCidMapText(rootEl, cidmap);
	}
	// 3) Meta verbatim (preserve if missing in hash)
	if (meta != null && meta !== "") {
		writeMetaText(rootEl, meta);
	}
}

// Build legacy hash text from DOM.
export function domToHashText(rootEl) {
	if (!rootEl) return "";
	const body = xmlToCustomMarkdown(rootEl);
	let out = body.replace(/\n+$/, "\n");
	const cid = readCidMapText(rootEl).replace(/\n+$/, "");
	if (cid && cid.trim() !== "") {
		out += (out.endsWith("\n") ? "" : "\n") + `# _CidMap\n${cid}\n`;
	}
	const meta = readMetaText(rootEl).replace(/\n+$/, "");
	if (meta && meta.trim() !== "") {
		out += (out.endsWith("\n") ? "" : "\n") + `# _Meta\n${meta}\n`;
	}
	return out;
}

// ----- Minimal DOM patcher (editor body → in-place DOM updates) -----------
function isSpecialTagU(tagU) {
	return tagU === "CIDMAP" || tagU === "META";
}
function kvSectionByTagU(tagU) {
	return KV_SECTIONS.has(tagU);
}
function findSectionByTag(rootEl, tagU) {
	const kids = Array.from(rootEl.children);
	for (const el of kids) {
		const tU = el.tagName.toUpperCase();
		if (isSpecialTagU(tU)) continue;
		if (tU === tagU) return el;
	}
	return null;
}
function childrenSectionsNoSpecial(container) {
	return Array.from(container.children).filter(
		(el) => !isSpecialTagU(el.tagName.toUpperCase())
	);
}
function sameText(a, b) {
	return String(a ?? "") === String(b ?? "");
}
function setAttrNotitle(el, on) {
	if (on) {
		if (!el.hasAttribute("notitle")) el.setAttribute("notitle", "");
	} else {
		if (el.hasAttribute("notitle")) el.removeAttribute("notitle");
	}
}
function updateKvSection(oldEl, newEl, secU) {
	// Build maps by TAG for children (direct element children only)
	const oldMap = new Map();
	Array.from(oldEl.children).forEach((c) => oldMap.set(c.tagName.toUpperCase(), c));
	const newKids = Array.from(newEl.children);
	const seen = new Set();
	// Update/create in new order
	for (const nk of newKids) {
		const kU = nk.tagName.toUpperCase();
		seen.add(kU);
		const ok = oldMap.get(kU);
		if (ok) {
			// Update text only if changed
			const oldT = ok.textContent;
			const newT = nk.textContent;
			if (!sameText(oldT, newT)) ok.textContent = newT;
		} else {
			// Create new child
			const created = document.createElement(nk.tagName);
			created.textContent = nk.textContent || "";
			oldEl.appendChild(created);
		}
	}
	// Remove any stale keys not present in new
	for (const [kU, ok] of oldMap.entries()) {
		if (!seen.has(kU)) {
			oldEl.removeChild(ok);
		}
	}
}
function updateFreeformSection(oldEl, newEl) {
	// Freeform sections keep only textContent (verbatim)
	const oldT = (oldEl.textContent || "").replace(/\r/g, "");
	const newT = (newEl.textContent || "").replace(/\r/g, "");
	if (!sameText(oldT, newT)) {
		oldEl.textContent = newT;
	}
}
function detachSpecial(rootEl) {
	let cid = null, meta = null;
	for (const c of Array.from(rootEl.children)) {
		const tU = c.tagName.toUpperCase();
		if (tU === "CIDMAP") cid = c;
		if (tU === "META") meta = c;
	}
	return { cid, meta };
}
function clearNonSpecial(rootEl) {
	for (const c of Array.from(rootEl.children)) {
		const tU = c.tagName.toUpperCase();
		if (isSpecialTagU(tU)) continue;
		rootEl.removeChild(c);
	}
}

// Patch only content sections in-place (preserves <CidMap>/<Meta> and their text).
export function patchDomFromEditorBody(rootEl, editorBodyText) {
	if (!rootEl) return;
	// Parse new editor body into XML fragment
	const inner = customMarkdownToXml(String(editorBodyText || ""));
	const tmp = document.createElement("div");
	tmp.innerHTML = inner;
	// Build desired new order (ignore any accidental special tags in parsed tree)
	const desired = childrenSectionsNoSpecial(tmp);
	// Reconcile per-section
	const reordered = [];
	for (const newSec of desired) {
		const secU = newSec.tagName.toUpperCase();
		const existing = findSectionByTag(rootEl, secU);
		let target = existing;
		if (!target) {
			target = document.createElement(newSec.tagName);
		}
		// notitle attr
		setAttrNotitle(target, newSec.hasAttribute("notitle"));
		// KV vs freeform
		if (kvSectionByTagU(secU)) {
			updateKvSection(target, newSec, secU);
		} else {
			updateFreeformSection(target, newSec);
		}
		reordered.push(target);
	}
	// Remove any old sections not present anymore
	const keepSet = new Set(reordered);
	for (const old of childrenSectionsNoSpecial(rootEl)) {
		if (!keepSet.has(old)) {
			rootEl.removeChild(old);
		}
	}
	// Re-append in desired order just if ordering differs
	const { cid, meta } = detachSpecial(rootEl);
	// If order already matches, skip churn
	let orderDiffers = false;
	{
		const current = childrenSectionsNoSpecial(rootEl);
		if (current.length !== reordered.length) {
			orderDiffers = true;
		} else {
			for (let i = 0; i < current.length; i++) {
				if (current[i] !== reordered[i]) {
					orderDiffers = true;
					break;
				}
			}
		}
	}
	if (orderDiffers) {
		clearNonSpecial(rootEl);
		for (const el of reordered) rootEl.appendChild(el);
		if (cid) rootEl.appendChild(cid);
		if (meta) rootEl.appendChild(meta);
	}
}
