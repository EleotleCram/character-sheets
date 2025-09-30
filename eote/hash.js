// URL hash persistence helpers (base64url of editor text) and compression utils
export function toBase64UrlUtf8(str) {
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
export function fromBase64UrlUtf8(b64url) {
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
export function bytesToBase64Url(bytes) {
	let bin = "";
	const CHUNK = 0x8000;
	for (let i = 0; i < bytes.length; i += CHUNK) {
		bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
	}
	return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function base64UrlToBytes(b64url) {
	const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
	const padLen = (4 - (b64.length % 4)) % 4;
	const padded = b64 + (padLen ? "=".repeat(padLen) : "");
	const bin = atob(padded);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}
export function compressionAvailable() {
	return typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";
}
export async function deflateToBase64Url(str) {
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
export async function inflateFromBase64Url(b64url) {
	const bytes = base64UrlToBytes(b64url);
	const ds = new DecompressionStream("deflate");
	const ab = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
	return new TextDecoder().decode(new Uint8Array(ab));
}
