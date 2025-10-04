import { mkCard, pill } from "./ui.js";
import { md2html } from "./markdown.js";
import { hydrateInlineDice, renderMarkdownSection } from "./render-markdown-section.js";

const text = (el) => (el ? el.textContent.trim() : "");
const app = document.getElementById("app");

export function renderDerived(el) {
	const sec = mkCard("Derived Stats", el);
	const kv = document.createElement("div");
	kv.className = "kv kv-grid";

	const num = (s, d = 0) => {
		const n = parseInt((s ?? "").toString().trim(), 10);
		return Number.isFinite(n) ? n : d;
	};
	const D = (sel) => text(el.querySelector(":scope > " + sel));

	// identify if this character is a droid
	const isDroid = text(document.querySelector("CharacterSheet > Header > Species")).trim().toLowerCase() === "droid";
	const woundsLabel = isDroid ? "Defects" : "Wounds";

	// pull from source
	const brawn = num(document.querySelector("CharacterSheet > Characteristics > Brawn")?.textContent, 0);
	const willpower = num(document.querySelector("CharacterSheet > Characteristics > Willpower")?.textContent, 0);
	// armor soak from Gear (+N soak)
	const gearText = text(document.querySelector("CharacterSheet > Gear"));
	const armorSoak = (gearText.match(/\+(\d+)\s*soak/gi) || [])
		.map((s) => num(s.replace(/[^0-9]/g, ""), 0))
		.reduce((a, b) => a + b, 0);
	// Dynamic totals: 10 + current stat + stable talent delta (and Soak base + delta)
	const deltas = window.__talentDeltas || { wound: 0, strain: 0, soak: 0 };
	const woundsBase = 10 + brawn;
	const strainBase = 10 + willpower;
	const woundsTotal = woundsBase + (deltas.wound || 0);
	const strainTotal = strainBase + (deltas.strain || 0);
	const soakBase = brawn + armorSoak;
	const soakTotal = soakBase + (deltas.soak || 0);
	const defR = num(D("DefenseRanged"), 0);
	const defM = num(D("DefenseMelee"), 0);

	// talent deltas by difference
	const soakTalent = Math.max(0, deltas.soak || 0);
	const woundTalent = Math.max(0, deltas.wound || 0);
	const strainTalent = Math.max(0, deltas.strain || 0);

	const writeInOf = (val) => `<span class="writein"></span> of <b>${val}</b>`;
	const deriv = (s) => (s ? ` <span class="muted">${s}</span>` : "");
	const add = (label, html, derivation = "") => {
		kv.insertAdjacentHTML(
			"beforeend",
			`
        <div class="kv-item">
          <span class="line"><b>${label}:</b> ${html}</span><br/>${deriv(derivation)}
        </div>
      `
		);
	};

	add(
		"Soak",
		`<b>${soakTotal}</b>`,
		`(Brawn ${brawn}${armorSoak ? ` + Armor ${armorSoak}` : ""}${soakTalent ? ` + Talent ${soakTalent}` : ""})`
	);

	add("Defense", `Ranged ${defR} / Melee ${defM}`);

	// label changes here if droid
	add(woundsLabel, writeInOf(woundsTotal), `(10 + Brawn ${brawn}${woundTalent ? ` + Talent ${woundTalent}` : ""})`);

	add(
		"Strain",
		writeInOf(strainTotal),
		`(10 + Willpower ${willpower}${strainTalent ? ` + Talent ${strainTalent}` : ""})`
	);

	sec.appendChild(kv);
	app.appendChild(sec);
}

export function renderCharacteristics(el) {
	const sec = mkCard("Characteristics", el);
	const grid = document.createElement("div");
	grid.className = "grid";
	["Brawn", "Agility", "Intellect", "Cunning", "Willpower", "Presence"].forEach((k) => {
		const v = text(el.querySelector(":scope > " + k));
		const d = document.createElement("div");
		d.className = "pill";
		d.innerHTML = `<b>${k}</b>&nbsp;${v}`;
		grid.appendChild(d);
	});
	sec.appendChild(grid);
	app.appendChild(sec);
}

export function renderHeader(el, opts = {}) {
	const { hydrateImages } = opts;

	function renderCoverIfAny(headerEl) {
		try {
			const coverRaw = text(headerEl.querySelector(":scope > Cover"));
			if (!coverRaw) return;
			// Convert markdown image to placeholder span; only cid: sources are allowed by md2html
			const html = md2html(coverRaw);
			// Detect if we actually got an image placeholder
			const probe = document.createElement("div");
			probe.innerHTML = html;
			const hasImg = !!probe.querySelector(".img-ph");
			if (!hasImg) return;

			// Title (reuse Title unless intentionally underscored)
			const sourceTitleText = text(headerEl.querySelector(":scope > Title"));
			const titleText = /^_/.test(sourceTitleText)
				? "EotE – Character Sheet"
				: sourceTitleText || "EotE – Character Sheet";

			const sec = document.createElement("section");
			sec.className = "cover-page";
			sec.dataset.section = "CoverPage";

			const h1 = document.createElement("h1");
			h1.innerHTML = md2html(titleText);
			sec.appendChild(h1);

			const imgWrap = document.createElement("div");
			imgWrap.className = "cover-image";
			imgWrap.innerHTML = html;
			sec.appendChild(imgWrap);

			// Bottom-center brand (singleton reused across renders to avoid flash)
			let brand = window.__coverBrandImg;
			if (!brand || brand.tagName !== "IMG") {
				brand = new Image();
				brand.className = "cover-brand";
				brand.src = "images/SWEotE.png";
				brand.alt = "Star Wars: Edge of the Empire";
				// Prefer eager decode so first appearance is crisp
				try { brand.loading = "eager"; } catch (_) {}
				try { brand.decoding = "sync"; } catch (_) {}
				try { if (brand.decode) brand.decode().catch(() => {}); } catch (_) {}
				window.__coverBrandImg = brand;
			}
			// Appending moves the same element; no re-create → no flicker
			sec.appendChild(brand);

			app.appendChild(sec);
			hydrateInlineDice(sec, hydrateImages); // also hydrates images
		} catch (_) {}
	}

	const head = document.createElement("header");
	head.className = "card";
	if (el && el.tagName) head.dataset.section = el.tagName;
	const h1 = document.createElement("h1");
	const sourceTitleText = text(el.querySelector(":scope > Title"));
	const titleText = /^_/.test(sourceTitleText) ? "EotE – Character Sheet" : sourceTitleText;
	h1.innerHTML = md2html(titleText);
	document.title = titleText;
	renderCoverIfAny(el);
	head.appendChild(h1);
	const sub = document.createElement("div");
	sub.className = "subhead";
	sub.appendChild(pill("Species", md2html(text(el.querySelector(":scope > Species")))));
	const career = md2html(text(el.querySelector(":scope > Career")));
	const spec = md2html(text(el.querySelector(":scope > Specialization")));
	sub.appendChild(pill("Career / Spec", `${career} → ${spec}`));
	head.appendChild(sub);
	app.appendChild(head);
}

// --- Thin wrappers over renderMarkdownSection (kept together here) ---------
export function renderGear(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Gear", el, { injectCredits: true, hydrateImages });
}
export function renderWeapons(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Weapons", el, { hydrateImages });
}
export function renderSkills(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Skills", el, { modeSkillsTable: true, hydrateImages });
}
export function renderCritical(el, opts = {}) {
	const { hydrateImages } = opts;
	const isDroid = text(document.querySelector("CharacterSheet > Header > Species")).trim().toLowerCase() === "droid";
	const title = isDroid ? "Critical Defects" : "Critical Injuries";
	renderMarkdownSection(title, el, { hydrateImages });
}
export function renderExperience(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Experience", el, { hydrateImages });
}
export function renderAppearance(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Appearance", el, { hydrateImages });
}
export function renderBackstory(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Backstory", el, { hydrateImages });
}
export function renderPersonality(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Personality", el, { hydrateImages });
}
export function renderCreed(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Creed", el, { pClass: "creed", hydrateImages });
}
export function renderObligations(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Obligations", el, { hydrateImages });
}
export function renderMotivations(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Motivations", el, { hydrateImages });
}
export function renderNotes(el, opts = {}) {
	const { hydrateImages } = opts;
	renderMarkdownSection("Notes", el, { hydrateImages });
}

