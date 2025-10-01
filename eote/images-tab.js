// Images tab UI (extracted from main.js)
import {
  getAllImages, getImage, putImage, deleteImage,
  sha256HexOfBlob, makeThumb, bytesToHuman,
  SOFT_LIMIT_BYTES, fetchBlobViaLink, touchLastUsed
} from "./images-core.js";
import { readCidMapText, writeCidMapText, domToHashText } from "./custom-syntax.js";
import { updateHashFromEditor } from "./url-hash.js";

// New canonical API name; keep legacy export for a short transition.
export const initImagesTab = initImagesPanel;

export function initImagesPanel({ panel, helpPane, ta, sourceRoot, openPanel, closePanel, markActive, showHelp }) {
  // Global pane handle preserved for CSS/show logic
  window.__imagesPane = window.__imagesPane || null;

  function ensureImagesPane() {
    if (window.__imagesPane) return window.__imagesPane;
    const pane = document.createElement("div");
    pane.id = "imagesPane";
    pane.className = "images-pane";
    pane.innerHTML = `<div class="images-strip" id="imagesStrip"></div>`;
    panel.appendChild(pane);
    window.__imagesPane = pane;
    return pane;
  }

  // Toast
  const toastEl = document.getElementById("toast");
  let toastTimer = null;
  function toast(msg, ms = 1400) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
  }
  function usageCountFor(hex) {
    try {
      const re = new RegExp(`cid:sha256-${hex}\\b`, "g");
      const m = (ta && ta.value ? ta.value : "").match(re);
      return m ? m.length : 0;
    } catch (_) {
      return 0;
    }
  }

  // Tile sizing
  const TILE_H = 154;
  const IMG_TOP_MARGIN = 8;
  const IMG_BOTTOM_MARGIN = 22;
  const IMG_SIDE_MARGINS = 16;
  function tileWidthPxFor(rec) {
    const th = Math.max(1, rec.th || rec.h || 1);
    const tw = Math.max(1, rec.tw || rec.w || 1);
    const imgHeight = Math.max(1, TILE_H - (IMG_TOP_MARGIN + IMG_BOTTOM_MARGIN));
    const imgWidth = Math.round((tw / th) * imgHeight);
    const tileWidth = Math.max(1, imgWidth + IMG_SIDE_MARGINS);
    return tileWidth;
  }
  function imageTileHTML(rec) {
    const n = usageCountFor(rec.id);
    const inuse = n > 0;
    const src = URL.createObjectURL(rec.thumb || rec.blob);
    const w = tileWidthPxFor(rec);
    return `
      <div class="image-tile ${inuse ? "inuse" : ""}" data-id="${rec.id}">
        <div class="tile-badge"${inuse ? "" : ' style="display:none"'}>In use (${n})</div>
        <div class="tile-ctrl ctrl-trash" title="Delete" aria-label="Delete">&#xf2ed;</div>
        <img alt="${rec.id}" src="${src}">
        <div class="tile-ctrl ctrl-copy" title="Copy Markdown" aria-label="Copy">&#xf24d;</div>
      </div>
    `;
  }
  function addTileHTML() {
    return `
      <div class="add-tile" id="addImageTile" title="Add image">
        <span class="plus-glyph" aria-hidden="true">+</span>
        <div class="label">Add Image</div>
      </div>
    `;
  }
  function ensureAddDialog() {
    let dlg = document.getElementById("addImageDialog");
    if (dlg) return dlg;
    dlg = document.createElement("dialog");
    dlg.id = "addImageDialog";
    dlg.innerHTML = `
      <div class="aid-head">Add Image</div>
      <div class="aid-body">
        <div class="aid-row">
          <button type="button" class="aid-btn" data-action="disk">From disk…</button>
          <span class="aid-note">Local-only: stays in this browser.</span>
        </div>
        <div class="aid-row">
          <input type="url" class="aid-input" placeholder="https://example.com/image.png" aria-label="Image URL" />
          <button type="button" class="aid-btn primary" data-action="link">Add from link</button>
        </div>
        <div class="aid-note">
          Note: Local images are <b>not</b> included in the shareable link (#hash).
          Images added via link will also appear when you share your sheet.
        </div>
        <div class="aid-note">
          Tip: Use Google Drive to share your images.
          <a href="#" class="aid-link" data-action="help-drive">Learn more</a>.
        </div>
      </div>
      <div class="aid-actions">
        <button type="button" class="aid-btn" data-action="close">Close</button>
      </div>
    `;
    document.body.appendChild(dlg);
    return dlg;
  }

  function appendCidMapLine(hex, url) {
    try {
      const h = String(hex || "").toLowerCase();
      const u = String(url || "");
      if (!/^[0-9a-f]{64}$/.test(h) || !/^https:\/\//i.test(u)) return;
      const text = readCidMapText(sourceRoot);
      const lines = String(text || "").replace(/\r/g, "").split("\n").filter(Boolean);
      const map = new Map();
      for (const l of lines) {
        const m = l.match(/^\s*cid:sha256-([0-9a-f]{64})\s*:(https:\/\/\S+)\s*$/i);
        if (m) map.set(m[1].toLowerCase(), `cid:sha256-${m[1].toLowerCase()}:${m[2]}`);
      }
      map.set(h, `cid:sha256-${h}:${u}`);
      const next = Array.from(map.values()).join("\n");
      writeCidMapText(sourceRoot, next);
      updateHashFromEditor(domToHashText(sourceRoot));
    } catch (e) {
      console.warn("[images] appendCidMapLine failed:", e);
    }
  }

  async function handleAddFromDisk() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = false;
    input.click();
    input.onchange = async () => {
      const file = (input.files && input.files[0]) || null;
      if (!file) return;
      if (file.size > SOFT_LIMIT_BYTES) {
        alert(
          `That file is too large (${bytesToHuman(file.size)}). The soft limit is ${bytesToHuman(
            SOFT_LIMIT_BYTES
          )}.`
        );
        return;
      }
      try {
        const { hex, bytesLen } = await sha256HexOfBlob(file);
        const id = hex;
        const existing = await getImage(id);
        if (existing) {
          toast("Image already added");
          return;
        }
        const { thumb, tw, th, w, h } = await makeThumb(file);
        const rec = {
          id,
          blob: file,
          mime: file.type || "application/octet-stream",
          bytes: bytesLen,
          w,
          h,
          addedAt: Date.now(),
          lastUsed: 0,
          thumb,
          tw,
          th,
        };
        await putImage(rec);
        toast("Image added");
        refreshImagesUI();
      } catch (e) {
        console.warn("[images] add-from-disk failed:", e);
        alert("Failed to add image from disk.");
      }
    };
  }
  async function handleAddFromLink(url) {
    try {
      if (!/^https:\/\//i.test(url)) {
        alert("Please provide a valid HTTPS image URL.");
        return;
      }
      const { blob, mime } = await fetchBlobViaLink(url);
      if (blob.size > SOFT_LIMIT_BYTES) {
        alert(`That file is too large (${bytesToHuman(blob.size)}).`);
        return;
      }
      const { hex, bytesLen } = await sha256HexOfBlob(blob);
      const id = hex;
      const existing = await getImage(id);
      if (existing) {
        appendCidMapLine(id, url);
        toast("Image already cached; link remembered");
        refreshImagesUI();
        return;
      }
      const { thumb, tw, th, w, h } = await makeThumb(blob);
      const rec = { id, blob, mime, bytes: bytesLen, w, h, addedAt: Date.now(), lastUsed: 0, thumb, tw, th };
      await putImage(rec);
      appendCidMapLine(id, url);
      toast("Image added from link");
      refreshImagesUI();
    } catch (e) {
      console.warn("[images] add-from-link failed:", e);
      alert("Failed to fetch image from link. The site may block cross-origin downloads.");
    }
  }

  async function refreshImagesUI() {
    try {
      ensureImagesPane();
      const strip = document.getElementById("imagesStrip");
      if (!strip) return;
      const all = await getAllImages();
      all.sort((a, b) => {
        const luA = a.lastUsed || 0,
          luB = b.lastUsed || 0;
        if (luA !== luB) return luB - luA;
        const aa = a.addedAt || 0,
          ab = b.addedAt || 0;
        return ab - aa;
      });
      strip.innerHTML = addTileHTML() + all.map(imageTileHTML).join("");
      wireImagesUI();
    } catch (e) {
      console.warn("[images] refresh failed:", e);
    }
  }

  function wireImagesUI() {
    const strip = document.getElementById("imagesStrip");
    if (!strip) return;
    const add = document.getElementById("addImageTile");
    if (add) {
      add.onclick = async () => {
        const dlg = ensureAddDialog();
        try {
          dlg.showModal();
        } catch (_) {
          dlg.setAttribute("open", "open");
        }
        const onClick = async (ev) => {
          const t = ev.target;
          if (!(t instanceof HTMLElement)) return;
          const action = t.getAttribute("data-action");
          if (!action) return;
          if (action === "close") {
            dlg.close && dlg.close();
            dlg.removeEventListener("click", onClick);
            dlg.parentElement && dlg.parentElement.removeChild(dlg);
            return;
          }
          if (action === "help-drive") {
            ev.preventDefault();
            dlg.close && dlg.close();
            dlg.removeEventListener("click", onClick);
            dlg.parentElement && dlg.parentElement.removeChild(dlg);
            showHelp && showHelp();
            const target = document.getElementById("help-drive");
            if (target) {
              target.scrollIntoView({ block: "start", behavior: "smooth" });
            }
            return;
          }
          if (action === "disk") {
            await handleAddFromDisk();
          } else if (action === "link") {
            const input = dlg.querySelector(".aid-input");
            const url = ((input && input.value) || "").trim();
            if (!url) {
              alert("Please paste an HTTPS image URL.");
              return;
            }
            await handleAddFromLink(url);
          }
        };
        dlg.addEventListener("click", onClick);
        dlg.addEventListener("close", () => {
          try {
            dlg.removeEventListener("click", onClick);
          } catch (_) {}
        });
      };
    }
    strip.addEventListener("click", async (ev) => {
      const target = ev.target;
      const tile = target.closest(".image-tile");
      if (!tile) return;
      const id = tile.getAttribute("data-id");
      if (!id) return;
      if (target.classList.contains("ctrl-copy")) {
        ev.stopPropagation();
        const md = `![alt](cid:sha256-${id})`;
        try {
          await navigator.clipboard.writeText(md);
          toast("Markdown copied");
          await touchLastUsed(id);
          refreshImagesUI();
        } catch (_) {
          alert("Failed to copy to clipboard.");
        }
      } else if (target.classList.contains("ctrl-trash")) {
        ev.stopPropagation();
        const n = usageCountFor(id);
        if (n > 0) {
          const ok = confirm(`This image is referenced ${n} time(s). Delete anyway?`);
          if (!ok) return;
        }
        try {
          await deleteImage(id);
          toast("Image deleted");
          refreshImagesUI();
        } catch (_) {
          alert("Failed to delete image.");
        }
      }
    });
  }

  function show() {
    ensureImagesPane();
    if (ta) ta.style.display = "none";
    if (helpPane) helpPane.style.display = "none";
    window.__imagesPane.style.display = "block";
    openPanel && openPanel();
    markActive && markActive("images");
    refreshImagesUI();
  }
  function toggle() {
    if (
      panel.classList.contains("open") &&
      window.__imagesPane &&
      getComputedStyle(window.__imagesPane).display !== "none"
    ) {
      closePanel && closePanel();
      markActive && markActive(null);
    } else {
      show();
    }
  }
  function onEditorInputUpdateBadges() {
    const strip = document.getElementById("imagesStrip");
    if (!strip) return;
    strip.querySelectorAll(".image-tile").forEach((tile) => {
      const id = tile.getAttribute("data-id");
      const n = usageCountFor(id);
      const badge = tile.querySelector(".tile-badge");
      if (n > 0) {
        tile.classList.add("inuse");
        if (badge) {
          badge.style.display = "inline-block";
          badge.textContent = `In use (${n})`;
        }
      } else {
        tile.classList.remove("inuse");
        if (badge) badge.style.display = "none";
      }
    });
  }

  // Hook live badge updates
  if (ta) ta.addEventListener("input", onEditorInputUpdateBadges);

  return { show, toggle, onEditorInputUpdateBadges };
}
