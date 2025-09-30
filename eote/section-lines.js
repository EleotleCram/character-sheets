// Return lines exactly as the author intended.
//
// Rules:
// - Uniformly dedent based on the smallest indent of any non-empty line.
// - If there is at least one non-empty line, drop at most ONE leading and
//   ONE trailing empty line (structural newlines from HTML formatting).
// - Preserve internal blank lines as ''.
// - If the section is whitespace-only: blank lines = newlineCount - 1.
// - If el is missing, synthesize `fallbackCount` empty lines.
export function sectionLines(el, opts = {}) {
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
