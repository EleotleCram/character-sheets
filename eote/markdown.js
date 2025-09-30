// md2html: very small markdown-to-HTML (currently only *bold* and image placeholders)
export function md2html(str) {
	if (!str) return "";
	// Markdown image → placeholder span (allow only cid:sha256-<hex>)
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

