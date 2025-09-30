export function pill(label, valHTML) {
	const sp = document.createElement("span");
	sp.className = "pill";
	sp.innerHTML = `${label}: <b>${valHTML}</b>`;
	return sp;
}

export function mkCard(titleHTML, srcEl) {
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
