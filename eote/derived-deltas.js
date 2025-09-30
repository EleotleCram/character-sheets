// --- Two-way derived thresholds -------------------------------------------
// Maintain stable talent deltas that adjust when user edits totals directly.
// Displayed totals are always: 10 + CurrentStat + TalentDelta
export function ensureTalentDeltas(root) {
	if (!window.__talentDeltas) {
		window.__talentDeltas = { wound: 0, strain: 0, soak: 0 };
	}
	if (!window.__lastXmlTotals) {
		window.__lastXmlTotals = { wounds: null, strain: null, soak: null };
	}
	if (!window.__lastBases) {
		window.__lastBases = { brawn: null, willpower: null, armorSoak: null };
	}
	const getInt = (sel, d = 0) => {
		const el = root.querySelector(sel);
		if (!el) return d;
		const v = parseInt(String(el.textContent || "").trim(), 10);
		return Number.isFinite(v) ? v : d;
	};
	const brawn = getInt("Characteristics > Brawn", 0);
	const willpower = getInt("Characteristics > Willpower", 0);
	const xmlWounds = getInt("Derived > Wounds", 10 + brawn);
	const xmlStrain = getInt("Derived > Strain", 10 + willpower);
	// Soak base = Brawn + armorSoak parsed from Gear
	const gearText = String(root.querySelector("Gear")?.textContent || "");
	const armorSoak = (gearText.match(/\+(\d+)\s*soak/gi) || [])
		.map((s) => parseInt(s.replace(/[^0-9]/g, ""), 10) || 0)
		.reduce((a, b) => a + b, 0);
	const soakBase = brawn + armorSoak;
	const xmlSoak = getInt("Derived > Soak", soakBase);

	const woundsBase = 10 + brawn;
	const strainBase = 10 + willpower;

	// On first run, initialize deltas from current XML totals.
	const firstRun =
		window.__lastXmlTotals.wounds === null &&
		window.__lastXmlTotals.strain === null &&
		window.__lastXmlTotals.soak === null;
	if (firstRun) {
		window.__talentDeltas.wound = Math.max(0, xmlWounds - (10 + brawn));
		window.__talentDeltas.strain = Math.max(0, xmlStrain - (10 + willpower));
		window.__talentDeltas.soak = Math.max(0, xmlSoak - soakBase);
		window.__lastXmlTotals = { wounds: xmlWounds, strain: xmlStrain, soak: xmlSoak };
		window.__lastBases = { brawn, willpower, armorSoak };
		return;
	}

	// Detect direct edits to totals by comparing to last seen XML totals.
	const userEditedWounds = window.__lastXmlTotals.wounds !== xmlWounds;
	const userEditedStrain = window.__lastXmlTotals.strain !== xmlStrain;
	const userEditedSoak = window.__lastXmlTotals.soak !== xmlSoak;

	// Detect base changes (characteristics/gear) since last pass.
	const baseChangedWounds = window.__lastBases.brawn !== brawn;
	const baseChangedStrain = window.__lastBases.willpower !== willpower;
	const baseChangedSoak = window.__lastBases.brawn !== brawn || window.__lastBases.armorSoak !== armorSoak;

	if (userEditedWounds || baseChangedWounds) window.__talentDeltas.wound = Math.max(0, xmlWounds - woundsBase);
	if (userEditedStrain || baseChangedStrain) window.__talentDeltas.strain = Math.max(0, xmlStrain - strainBase);
	if (userEditedSoak || baseChangedSoak) window.__talentDeltas.soak = Math.max(0, xmlSoak - soakBase);

	// Update last seen XML totals for next comparison
	window.__lastXmlTotals = { wounds: xmlWounds, strain: xmlStrain, soak: xmlSoak };
	window.__lastBases = { brawn, willpower, armorSoak };
}
