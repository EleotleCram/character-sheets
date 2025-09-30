import { caseOfSection } from "./custom-syntax.js";

// Determine the current editor section name based on caret position.
export function currentEditorSectionName(text, caretPos) {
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

// Scroll the rendered section (in #app) into view based on the canonical name.
export function scrollRenderedSectionIntoView(secCase) {
	if (!secCase) return;
	try {
		const app = document.getElementById("app");
		if (!app) return;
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
