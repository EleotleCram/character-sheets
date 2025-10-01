// Share tab/dialog (minimized link + shortener + Meta tracking)
import { readMetaText, writeMetaText, readCidMapText, writeCidMapText, domToHashText } from "./custom-syntax.js";
import { toBase64UrlUtf8, compressionAvailable, deflateToBase64Url } from "./hash.js";
import { updateHashFromEditor } from "./url-hash.js";

// Build safe slug from Title
function buildDocSlugFromTitle(titleRaw){
  let t = String(titleRaw||'').trim();
  if (!t) return 'sheet';
  // Remove any parentheses content
  t = t.replace(/\([^)]*\)/g, '');
  // Normalize unicode dashes/quotes and spaces
  t = t.replace(/[–—―]/g, '-').replace(/\s+/g, ' ');
  // Remove leading/trailing punctuation
  t = t.trim();
  // Map to safe: keep letters, numbers, dash; convert spaces/underscores to dash
  t = t.replace(/[_\s]+/g, '-');
  t = t.replace(/[^A-Za-z0-9-]+/g, '');
  // Collapse multiple dashes
  t = t.replace(/-+/g, '-');
  // Trim dashes
  t = t.replace(/^-+/, '').replace(/-+$/, '');
  if (!t) return 'sheet';
  return t;
}

// Minimal MD5 implementation (hex) for small text payloads
// Adapted tiny implementation (public domain style), sufficient for this use.
function md5Hex(str) {
  function toUtf8Bytes(s) {
    return new TextEncoder().encode(s);
  }
  const x = (function(bytes){
    const len = bytes.length;
    const n = (((len + 8) >>> 6) + 1) * 16;
    const out = new Uint32Array(n);
    for (let i=0;i<len;i++){
      out[i>>2] |= bytes[i] << ((i%4) * 8);
    }
    out[len>>2] |= 0x80 << ((len%4) * 8);
    out[n-2] = len * 8;
    return out;
  })(toUtf8Bytes(str));
  let a=1732584193, b=-271733879, c=-1732584194, d=271733878;
  function ff(a,b,c,d,x,s,t){a=((a+((b&c)|((~b)&d))+x+t)|0);return (((a<<s)|(a>>> (32-s)))+b)|0;}
  function gg(a,b,c,d,x,s,t){a=((a+((b&d)|(c&(~d)))+x+t)|0);return (((a<<s)|(a>>> (32-s)))+b)|0;}
  function hh(a,b,c,d,x,s,t){a=((a+(b^c^d)+x+t)|0);return (((a<<s)|(a>>> (32-s)))+b)|0;}
  function ii(a,b,c,d,x,s,t){a=((a+(c^(b|(~d)))+x+t)|0);return (((a<<s)|(a>>> (32-s)))+b)|0;}
  for (let i=0;i<x.length;i+=16){
    let oa=a,ob=b,oc=c,od=d;
    a=ff(a,b,c,d,x[i+0],7,-680876936); d=ff(d,a,b,c,x[i+1],12,-389564586); c=ff(c,d,a,b,x[i+2],17,606105819); b=ff(b,c,d,a,x[i+3],22,-1044525330);
    a=ff(a,b,c,d,x[i+4],7,-176418897); d=ff(d,a,b,c,x[i+5],12,1200080426); c=ff(c,d,a,b,x[i+6],17,-1473231341); b=ff(b,c,d,a,x[i+7],22,-45705983);
    a=ff(a,b,c,d,x[i+8],7,1770035416); d=ff(d,a,b,c,x[i+9],12,-1958414417); c=ff(c,d,a,b,x[i+10],17,-42063); b=ff(b,c,d,a,x[i+11],22,-1990404162);
    a=ff(a,b,c,d,x[i+12],7,1804603682); d=ff(d,a,b,c,x[i+13],12,-40341101); c=ff(c,d,a,b,x[i+14],17,-1502002290); b=ff(b,c,d,a,x[i+15],22,1236535329);
    a=gg(a,b,c,d,x[i+1],5,-165796510); d=gg(d,a,b,c,x[i+6],9,-1069501632); c=gg(c,d,a,b,x[i+11],14,643717713); b=gg(b,c,d,a,x[i+0],20,-373897302);
    a=gg(a,b,c,d,x[i+5],5,-701558691); d=gg(d,a,b,c,x[i+10],9,38016083); c=gg(c,d,a,b,x[i+15],14,-660478335); b=gg(b,c,d,a,x[i+4],20,-405537848);
    a=gg(a,b,c,d,x[i+9],5,568446438); d=gg(d,a,b,c,x[i+14],9,-1019803690); c=gg(c,d,a,b,x[i+3],14,-187363961); b=gg(b,c,d,a,x[i+8],20,1163531501);
    a=gg(a,b,c,d,x[i+13],5,-1444681467); d=gg(d,a,b,c,x[i+2],9,-51403784); c=gg(c,d,a,b,x[i+7],14,1735328473); b=gg(b,c,d,a,x[i+12],20,-1926607734);
    a=hh(a,b,c,d,x[i+5],4,-378558); d=hh(d,a,b,c,x[i+8],11,-2022574463); c=hh(c,d,a,b,x[i+11],16,1839030562); b=hh(b,c,d,a,x[i+14],23,-35309556);
    a=hh(a,b,c,d,x[i+1],4,-1530992060); d=hh(d,a,b,c,x[i+4],11,1272893353); c=hh(c,d,a,b,x[i+7],16,-155497632); b=hh(b,c,d,a,x[i+10],23,-1094730640);
    a=hh(a,b,c,d,x[i+13],4,681279174); d=hh(d,a,b,c,x[i+0],11,-358537222); c=hh(c,d,a,b,x[i+3],16,-722521979); b=hh(b,c,d,a,x[i+6],23,76029189);
    a=hh(a,b,c,d,x[i+9],4,-640364487); d=hh(d,a,b,c,x[i+12],11,-421815835); c=hh(c,d,a,b,x[i+15],16,530742520); b=hh(b,c,d,a,x[i+2],23,-995338651);
    a=ii(a,b,c,d,x[i+0],6,-198630844); d=ii(d,a,b,c,x[i+7],10,1126891415); c=ii(c,d,a,b,x[i+14],15,-1416354905); b=ii(b,c,d,a,x[i+5],21,-57434055);
    a=ii(a,b,c,d,x[i+12],6,1700485571); d=ii(d,a,b,c,x[i+3],10,-1894986606); c=ii(c,d,a,b,x[i+10],15,-1051523); b=ii(b,c,d,a,x[i+1],21,-2054922799);
    a=ii(a,b,c,d,x[i+8],6,1873313359); d=ii(d,a,b,c,x[i+15],10,-30611744); c=ii(c,d,a,b,x[i+6],15,-1560198380); b=ii(b,c,d,a,x[i+13],21,1309151649);
    a=((a+oa)|0); b=((b+ob)|0); c=((c+oc)|0); d=((d+od)|0);
  }
  function rhex(n){ let s="", j; for(j=0;j<4;j++) s+=("0"+(((n>>>(j*8))&255).toString(16))).slice(-2); return s; }
  return rhex(a)+rhex(b)+rhex(c)+rhex(d);
}

function getTitleFromDom(rootEl) {
  try {
    const header = Array.from(rootEl.children).find(c => c.tagName.toUpperCase()==="HEADER");
    if (!header) return "";
    const title = Array.from(header.children).find(c => c.tagName.toUpperCase()==="TITLE");
    return (title && title.textContent) || "";
  } catch (_) {
    return "";
  }
}

function parseMetaToMap(text) {
  const map = new Map();
  String(text||"").split("\n").forEach(line=>{
    const m = line.match(/^\s*share:([a-z]+)\s*=\s*(.*)\s*$/i);
    if (m) map.set(m[1].toLowerCase(), m[2]);
  });
  return map;
}
function mapToMetaText(metaMap, originalText) {
  // Preserve any non-share:* lines from existing Meta
  const lines = String(originalText||"").split("\n").filter(Boolean).filter(l=>!/^s*share:[a-z]+=/i.test(l.trim()));
  const extras = [];
  for (const [k,v] of metaMap.entries()) extras.push(`share:${k}=${String(v||"")}`);
  return [...lines, ...extras].join("\n");
}

async function minimizedUrlForText(editorFullText) {
  const base = location.origin + location.pathname + location.search;
  let encodedPlain = "";
  try { encodedPlain = toBase64UrlUtf8(editorFullText); } catch (_){}
  let choose = encodedPlain;
  if (compressionAvailable()) {
    try {
      const encZ = await deflateToBase64Url(editorFullText);
      if (encZ && ("z:".length + encZ.length) < encodedPlain.length) {
        choose = "z:" + encZ;
      }
    } catch (_){}
  }
  return base + "#" + choose;
}

async function requestShortUrl({ targetUrl, descriptivePath }) {
  const body = { targetUrl, descriptivePath };
  const res = await fetch("https://short.eleotlecram.workers.dev/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // Do not set Origin header; the browser will include it automatically.
    mode: "cors",
    redirect: "follow",
    credentials: "omit",
  });
  if (!res.ok) {
    throw new Error(`Shortener failed (${res.status})`);
  }
  const data = await res.json().catch(()=>null);
  if (!data || !data.shortPath) throw new Error("Shortener returned no shortPath");
  const shortPath = String(data.shortPath);
  // Ensure leading slash present; construct full URL under the same worker
  const full = "https://short.eleotlecram.workers.dev" + (shortPath.startsWith("/") ? shortPath : ("/" + shortPath));
  return full;
}

function ensureShareDialog() {
  let dlg = document.getElementById("shareDialog");
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "shareDialog";
  dlg.innerHTML = `
    <div class="share-head">Share</div>
    <div class="share-body">
      <div class="share-note">This link contains a minimized version of your current URL.</div>
      <div class="share-row">
        <input type="url" class="share-input" id="shareUrlInput" readonly value="">
        <button type="button" class="share-copy" id="shareCopyBtn" title="Copy" aria-label="Copy">&#xf24d;</button>
      </div>
      <div class="share-meta" id="shareMetaInfo"></div>
    </div>
    <div class="share-actions">
      <button type="button" class="share-btn" id="shareCloseBtn">Close</button>
    </div>
  `;
  document.body.appendChild(dlg);
  // hook close
  dlg.querySelector("#shareCloseBtn").addEventListener("click", ()=> {
    try { dlg.close(); } catch(_) {}
  });
  dlg.addEventListener("close", () => {
    // no-op
  });
  return dlg;
}

export function initShareTab({ ta, sourceRoot }) {
  async function computeOrReuseUrl() {
    // 1) Gather current editor content (no metadata)
    const editorBody = String(ta && ta.value || "");
    const md5 = md5Hex(editorBody);
    // 2) Derive slug from Title
    const titleRaw = getTitleFromDom(sourceRoot);
    const slug = buildDocSlugFromTitle(titleRaw);
    // 3) Meta map
    const metaText = readMetaText(sourceRoot);
    const meta = parseMetaToMap(metaText);
    const prevSlug = meta.get("title") || "";
    const prevMd5 = meta.get("md5") || "";
    const prevUrl = meta.get("url") || "";
    const prevVer = parseInt(meta.get("version") || "0", 10) || 0;
    // 4) Versioning
    let version = 1;
    let needNewShort = true;
    if (prevSlug === slug) {
      if (prevMd5 === md5 && prevUrl) {
        version = Math.max(1, prevVer || 1);
        needNewShort = false;
      } else {
        version = Math.max(1, (prevVer || 0) + 1);
        needNewShort = true;
      }
    } else {
      version = 1;
      needNewShort = true;
    }
    // 5) Build full minimized URL payload (DOM → hash text)
    const fullText = domToHashText(sourceRoot);
    const targetUrl = await minimizedUrlForText(fullText);
    let finalUrl = prevUrl;
    if (needNewShort) {
      const descriptivePath = `/${slug}/v${version}`;
      try {
        finalUrl = await requestShortUrl({ targetUrl, descriptivePath });
      } catch (e) {
        // Fallback: if shortener fails, show the (long) minimized URL
        finalUrl = targetUrl;
      }
    }
    // 6) Persist Meta and URL hash (so state is shareable/bookmarkable)
    meta.set("title", slug);
    meta.set("version", String(version));
    meta.set("md5", md5);
    if (finalUrl) meta.set("url", finalUrl);
    const nextMetaText = mapToMetaText(meta, metaText);
    writeMetaText(sourceRoot, nextMetaText);
    updateHashFromEditor(domToHashText(sourceRoot));
    return { url: finalUrl, version, slug, md5, shortRequested: needNewShort, targetUrl };
  }

  async function open() {
    const dlg = ensureShareDialog();
    // Optimistic placeholder while computing
    const input = dlg.querySelector("#shareUrlInput");
    const metaInfo = dlg.querySelector("#shareMetaInfo");
    input.value = "Computing link…";
    metaInfo.textContent = "";
    try {
      const { url, version, slug, md5, shortRequested, targetUrl } = await computeOrReuseUrl();
      input.value = url || targetUrl || "";
      metaInfo.textContent = `title=${slug}  version=v${version}  md5=${md5.slice(0,8)}… ${shortRequested ? "(new)" : "(cached)"}`;
    } catch (e) {
      input.value = "Failed to build link";
      metaInfo.textContent = "";
    }
    // Wire copy
    const copyBtn = dlg.querySelector("#shareCopyBtn");
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(input.value);
        copyBtn.textContent = "✓";
        setTimeout(()=>{ copyBtn.innerHTML = "&#xf24d;"; }, 900);
      } catch (_){
        alert("Failed to copy to clipboard.");
      }
    };
    try { dlg.showModal(); } catch (_){ dlg.setAttribute("open","open"); }
  }

  return { open };
}

