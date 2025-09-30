import {
	toBase64UrlUtf8,
	fromBase64UrlUtf8,
	compressionAvailable,
	deflateToBase64Url,
	inflateFromBase64Url,
} from "./hash.js";

// Dev helper: decode the current location.hash into plain text (supports deflate 'z:' form).
export async function __decodeCurrentHash() {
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

// Persist editor text to location.hash using base64url, preferring compressed 'z:' if smaller.
export function updateHashFromEditor(editorText) {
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
			try {
				location.hash = choose;
			} catch (_) {
				/* no-op */
			}
		}
	})();
}

// Try to decode the current hash and load it into the given textarea; returns boolean success.
export function tryLoadFromHashIntoEditor(textarea) {
	const rawFull = (location.hash || "").replace(/^#/, "");
	if (!rawFull) return false;
	if (/^z:/.test(rawFull)) {
		const payload = rawFull.slice(2);
		if (compressionAvailable()) {
			(async () => {
				try {
					const text = await inflateFromBase64Url(payload);
					textarea.value = text;
					try { textarea.setSelectionRange(0, 0); textarea.scrollTop = 0; } catch (_) {}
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
