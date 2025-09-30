// Webfont loading gate (prevents fallback→webfont flicker)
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
