// Screen-only pagination (packs cards into fixed-height "paper" pages)
export function simulatePagination() {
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

