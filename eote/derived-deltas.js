// --- Two-way derived thresholds -------------------------------------------
// Maintain stable talent deltas that adjust when user edits totals directly.
// Displayed totals are always: Base + TalentDelta, where:
//   Wounds Base = 10 + Brawn
//   Strain Base = 10 + Willpower
//   Soak   Base = Brawn + armorSoak(+N soak in Gear)
//
// IMPORTANT:
// - Inference on load/hash: if XML total > base, infer delta = total - base (clamped ≥ 0).
// - Base changes alone must NOT change deltas; instead, rewrite XML totals to base + existing delta.
// - Direct user edits to a Derived total re-infer that stat's delta from (newTotal - base), clamped ≥ 0,
//   and normalize XML total back to base + delta (prevents illegal < base totals).

function initGlobals() {
	if (!window.__talentDeltas) window.__talentDeltas = { wound: 0, strain: 0, soak: 0 };
	if (!window.__lastXmlTotals) window.__lastXmlTotals = { wounds: null, strain: null, soak: null };
	if (!window.__lastBases) window.__lastBases = { brawn: null, willpower: null, armorSoak: null };
}

function getInt(root, sel, d = 0) {
	const el = root.querySelector(sel);
	if (!el) return d;
	const v = parseInt(String(el.textContent || "").trim(), 10);
	return Number.isFinite(v) ? v : d;
}

function ensureDerivedChild(root, tag) {
	let derived = root.querySelector("Derived");
	if (!derived) {
		derived = document.createElement("Derived");
		root.appendChild(derived);
	}
	let child = derived.querySelector(`:scope > ${tag}`);
	if (!child) {
		child = document.createElement(tag);
		derived.appendChild(child);
	}
	return child;
}

function setDerivedInt(root, tag, val) {
	const el = ensureDerivedChild(root, tag);
	const next = String(Number(val) | 0);
	if ((el.textContent || "").trim() !== next) {
		el.textContent = next;
		return true;
	}
	return false;
}

export function resetTalentDeltas() {
	window.__talentDeltas = { wound: 0, strain: 0, soak: 0 };
	window.__lastXmlTotals = { wounds: null, strain: null, soak: null };
	window.__lastBases = { brawn: null, willpower: null, armorSoak: null };
}

// Returns { changedDom: boolean } to signal whether we rewrote XML totals programmatically.
export function ensureTalentDeltas(root) {
	initGlobals();

	// Current bases (always recompute from DOM)
	const brawn = getInt(root, "Characteristics > Brawn", 0);
	const willpower = getInt(root, "Characteristics > Willpower", 0);
	const gearText = String(root.querySelector("Gear")?.textContent || "");
	const armorSoak = (gearText.match(/\+(\d+)\s*soak/gi) || [])
		.map((s) => parseInt(s.replace(/[^0-9]/g, ""), 10) || 0)
		.reduce((a, b) => a + b, 0);
	const woundsBase = 10 + brawn;
	const strainBase = 10 + willpower;
	const soakBase = brawn + armorSoak;

	// Current XML totals
	let xmlWounds = getInt(root, "Derived > Wounds", woundsBase);
	let xmlStrain = getInt(root, "Derived > Strain", strainBase);
	let xmlSoak = getInt(root, "Derived > Soak", soakBase);

	// First-run inference (on bootstrap / post-hash apply)
	const firstRun =
		window.__lastXmlTotals.wounds === null &&
		window.__lastXmlTotals.strain === null &&
		window.__lastXmlTotals.soak === null;
	if (firstRun) {
		window.__talentDeltas.wound = Math.max(0, xmlWounds - woundsBase);
		window.__talentDeltas.strain = Math.max(0, xmlStrain - strainBase);
		window.__talentDeltas.soak = Math.max(0, xmlSoak - soakBase);
		window.__lastXmlTotals = { wounds: xmlWounds, strain: xmlStrain, soak: xmlSoak };
		window.__lastBases = { brawn, willpower, armorSoak };
		return { changedDom: false };
	}

	// Detect user edits (XML total changed vs last snapshot)
	const userEditedWounds = window.__lastXmlTotals.wounds !== xmlWounds;
	const userEditedStrain = window.__lastXmlTotals.strain !== xmlStrain;
	const userEditedSoak = window.__lastXmlTotals.soak !== xmlSoak;
	// Detect base changes (characteristics/gear)
	const baseChangedWounds = window.__lastBases.brawn !== brawn;
	const baseChangedStrain = window.__lastBases.willpower !== willpower;
	const baseChangedSoak =
		window.__lastBases.brawn !== brawn || window.__lastBases.armorSoak !== armorSoak;

	let changedDom = false;
	let baseDomWrite = false;
	let userDomWrite = false;

	// Wounds
	if (userEditedWounds) {
		window.__talentDeltas.wound = Math.max(0, xmlWounds - woundsBase);
		const desired = woundsBase + (window.__talentDeltas.wound || 0);
		if (xmlWounds !== desired) {
			const wrote = setDerivedInt(root, "Wounds", desired);
			changedDom = wrote || changedDom;
			userDomWrite = wrote || userDomWrite;
			xmlWounds = desired;
		}
	} else if (baseChangedWounds) {
		const desired = woundsBase + (window.__talentDeltas.wound || 0);
		if (xmlWounds !== desired) {
			const wrote = setDerivedInt(root, "Wounds", desired);
			changedDom = wrote || changedDom;
			baseDomWrite = wrote || baseDomWrite;
			xmlWounds = desired;
		}
	}

	// Strain
	if (userEditedStrain) {
		window.__talentDeltas.strain = Math.max(0, xmlStrain - strainBase);
		const desired = strainBase + (window.__talentDeltas.strain || 0);
		if (xmlStrain !== desired) {
			const wrote = setDerivedInt(root, "Strain", desired);
			changedDom = wrote || changedDom;
			userDomWrite = wrote || userDomWrite;
			xmlStrain = desired;
		}
	} else if (baseChangedStrain) {
		const desired = strainBase + (window.__talentDeltas.strain || 0);
		if (xmlStrain !== desired) {
			const wrote = setDerivedInt(root, "Strain", desired);
			changedDom = wrote || changedDom;
			baseDomWrite = wrote || baseDomWrite;
			xmlStrain = desired;
		}
	}

	// Soak
	if (userEditedSoak) {
		window.__talentDeltas.soak = Math.max(0, xmlSoak - soakBase);
		const desired = soakBase + (window.__talentDeltas.soak || 0);
		if (xmlSoak !== desired) {
			const wrote = setDerivedInt(root, "Soak", desired);
			changedDom = wrote || changedDom;
			userDomWrite = wrote || userDomWrite;
			xmlSoak = desired;
		}
	} else if (baseChangedSoak) {
		const desired = soakBase + (window.__talentDeltas.soak || 0);
		if (xmlSoak !== desired) {
			const wrote = setDerivedInt(root, "Soak", desired);
			changedDom = wrote || changedDom;
			baseDomWrite = wrote || baseDomWrite;
			xmlSoak = desired;
		}
	}

	// Update snapshots AFTER any programmatic DOM writebacks
	window.__lastXmlTotals = { wounds: xmlWounds, strain: xmlStrain, soak: xmlSoak };
	window.__lastBases = { brawn, willpower, armorSoak };
	return { changedDom, changedFromBase: !!baseDomWrite, changedFromUser: !!userDomWrite };
}
