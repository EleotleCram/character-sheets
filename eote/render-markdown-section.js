import { mkCard } from "./ui.js";
import { md2html } from "./markdown.js";
import { makeD12, makeD8, diceFromText } from "./dice.js";
import { sectionLines } from "./section-lines.js";

const app = document.getElementById("app");

export function hydrateInlineDice(container, hydrateImages) {
	// Replace inline dice placeholders with SVGs
	container.querySelectorAll(".dice-inline.d12").forEach((n) => {
		const svg = makeD12();
		n.replaceWith(svg);
	});
	container.querySelectorAll(".dice-inline.d8").forEach((n) => {
		const svg = makeD8();
		n.replaceWith(svg);
	});
	// Immediately hydrate images in the same container (if exposed by main)
	try {
		if (typeof hydrateImages === "function") hydrateImages(container);
	} catch (_) {}
}

export function renderMarkdownSection(title, el, opts = {}) {
	const { pClass = "", injectCredits = false, modeSkillsTable = false } = opts;

	const sec = mkCard(title, el);
	const { hasContent, lines } = sectionLines(el, { minLinesIfEmpty: 0 });
	if (!hasContent && lines.length === 0) {
		app.appendChild(sec);
		hydrateInlineDice(sec, opts.hydrateImages);
		return;
	}

	// Small scoped helpers
	const writeInLine = () => `<span class="writein line"></span>`;
	const writeInBlock = () => `<span class="writein block"></span>`;
	const writeInFill = () => `<span class="writein fill"></span>`;
	const boxesHTML = (n) =>
		`<div class="boxes">${Array.from({ length: n }, () => `<span class="box"></span>`).join("")}</div>`;

	// Bullet cells:
	//   eatLeadingStar=true  -> consume an optional leading '*' (for two-col mode convenience)
	//   eatLeadingStar=false -> DO NOT consume leading '*' (preserve bold like "*Bounty:*")
	function renderBulletCell(raw, eatLeadingStar = true) {
		let s0 = (raw || "").trim();
		if (eatLeadingStar) s0 = s0.replace(/^\s*\*\s*/, "").trim(); // optional '*' + space
		if (!s0) return writeInLine();

		// "Label: ______" → label + flex fill
		const colon = s0.match(/^(.+?):\s*(?:_+)?\s*$/);
		if (colon) {
			return `<div class="li-row"><span>${md2html(colon[1].trim())}:</span>${writeInFill()}</div>`;
		}

		// Any underscores anywhere → label + flex fill
		if (/_{3,}/.test(s0)) {
			const before = s0
				.replace(/_{3,}.*/, "")
				.replace(/:\s*$/, "")
				.trim();
			if (before) return `<div class="li-row"><span>${md2html(before)}:</span>${writeInFill()}</div>`;
			return `<div class="li-row">${writeInFill()}</div>`;
		}

		// Gear boxes "×N"
		const m = s0.match(/(?:×|x|X)\s*(\d+)\b/);
		const label = md2html(s0.replace(/(?:×|x|X)\s*\d+\b/, "").trim());
		const n = m ? parseInt(m[1], 10) || 0 : 0;
		return `${label}${n > 0 ? `<br>${boxesHTML(n)}` : ""}`;
	}

	// ---------- Mode A: Two-column bulletted list ----------
	function renderModeTwoColumnBullettedList() {
		const rows = lines.map((line) => {
			if (!line || !line.trim()) return ["", ""];
			const ix = line.indexOf("|");
			return ix === -1 ? [line, ""] : [line.slice(0, ix), line.slice(ix + 1)];
		});

		// In two-col mode, allow a leading '*' per cell for human-friendly input
		const leftLis = rows.map(([L]) => `<li>${renderBulletCell(L, true)}</li>`).join("");
		const rightLis = rows.map(([, R]) => `<li>${renderBulletCell(R, true)}</li>`).join("");

		if (injectCredits) {
			sec.insertAdjacentHTML(
				"beforeend",
				`
          <div class="gear-columns">
            <div class="gear-col"><ul>${leftLis}</ul></div>
            <div class="gear-col">
              <div class="credits"><h2 style="display:inline-block;">Credits</h2>
                <div class="writein" style="min-width:61mm;"></div>
              </div>
              <ul>${rightLis}</ul>
            </div>
          </div>
        `
			);
		} else {
			sec.insertAdjacentHTML(
				"beforeend",
				`
          <div class="gear-columns">
            <div class="gear-col"><ul>${leftLis}</ul></div>
            <div class="gear-col"><ul>${rightLis}</ul></div>
          </div>
        `
			);
		}

		app.appendChild(sec);
		hydrateInlineDice(sec, opts.hydrateImages);
	}

	// ---------- Mode B: Table ----------
	function renderModeTable() {
		const rows = lines.map((s) => s.trim()).filter(Boolean);
		const header = rows[0].split("|").map((s) => s.trim());
		let body = rows.slice(1);

		// Skills augmentation: when enabled, add Stat + Dice Pool columns automatically.
		const isSkillsSection = el && el.tagName === "SKILLS";
		const augmentSkills = !!modeSkillsTable && isSkillsSection;

		// Build characteristic values and skill→stat mapping if we are augmenting
		let ch = null;
		let skillToStat = null;
		if (augmentSkills) {
			ch = {
				Br: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Brawn")?.textContent || "0",
					10
				),
				Ag: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Agility")?.textContent || "0",
					10
				),
				Int: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Intellect")?.textContent || "0",
					10
				),
				Cun: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Cunning")?.textContent || "0",
					10
				),
				Will: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Willpower")?.textContent || "0",
					10
				),
				Pr: parseInt(
					document.querySelector("CharacterSheet > Characteristics > Presence")?.textContent || "0",
					10
				),
			};
			const pairs = [
				["Astrogation", "Int"],
				["Athletics", "Br"],
				["Charm", "Pr"],
				["Coercion", "Will"],
				["Computers", "Int"],
				["Cool", "Pr"],
				["Coordination", "Ag"],
				["Deception", "Cun"],
				["Discipline", "Will"],
				["Leadership", "Pr"],
				["Mechanics", "Int"],
				["Medicine", "Int"],
				["Negotiation", "Pr"],
				["Perception", "Cun"],
				["Piloting (Planetary)", "Ag"],
				["Piloting (Space)", "Ag"],
				["Resilience", "Br"],
				["Skulduggery", "Cun"],
				["Stealth", "Ag"],
				["Streetwise", "Cun"],
				["Survival", "Cun"],
				["Vigilance", "Will"],
				["Brawl", "Br"],
				["Gunnery", "Ag"],
				["Melee", "Br"],
				["Ranged (Light)", "Ag"],
				["Ranged (Heavy)", "Ag"],
				["Knowledge (Core Worlds)", "Int"],
				["Knowledge (Education)", "Int"],
				["Knowledge (Lore)", "Int"],
				["Knowledge (Outer Rim)", "Int"],
				["Knowledge (Underworld)", "Int"],
				["Knowledge (Xenology)", "Int"],
			];
			skillToStat = Object.fromEntries(pairs);
		}

		// "_______" immediately after header → restore last-row border
		let withLastBorder = false;
		if (body.length && /^_+$/.test(body[0].replace(/\s+/g, ""))) {
			withLastBorder = true;
			body = body.slice(1);
		}
		const tblClass = withLastBorder ? "table table-with-last-row-border" : "table";

		// Identify dice columns by header
		const diceColIdx = header.reduce((acc, h, i) => {
			if (/^dice(\s*pool)?$/i.test(h)) acc.push(i);
			return acc;
		}, []);

		// If augmenting Skills, rewrite header and remember indices
		let idxSkill = -1,
			idxCareer = -1,
			idxRank = -1;
		if (augmentSkills) {
			idxSkill = header.findIndex((h) => /^skill$/i.test(h));
			idxCareer = header.findIndex((h) => /^career$/i.test(h));
			idxRank = header.findIndex((h) => /^rank$/i.test(h));
			if (idxSkill !== -1 && idxRank !== -1) {
				// Append Stat and Dice Pool at the END of the table
				header.push("Stat");
				header.push("Dice Pool");
				diceColIdx.length = 0;
				diceColIdx.push(header.length - 1); // Dice Pool is the last column
			}
		}

		const thead = `
        <thead>
          <tr>${header.map((h) => `<th>${md2html(h)}</th>`).join("")}</tr>
        </thead>
      `;

		const tbody = body
			.map((line) => {
				const cells = line.split("|").map((s) => s.trim());

				// For Skills: derive Stat and Dice Pool and inject into row
				if (augmentSkills && idxSkill !== -1 && idxRank !== -1) {
					const name = (cells[idxSkill] || "").trim();
					const statAbbr = (skillToStat && skillToStat[name]) || "";
					const statVal = statAbbr ? ch[statAbbr] || 0 : 0;
					const rankVal = parseInt(cells[idxRank] || "0", 10) || 0;
					// Correct rule: start with Ability = characteristic; replace up to N with Proficiency
					let abil = statVal;
					const prof = Math.min(rankVal, abil);
					abil = abil - prof;
					const parts = [];
					if (prof > 0) parts.push(`${prof} Proficiency`);
					if (abil > 0) parts.push(`${abil} Ability`);
					const diceText = parts.join(" + ");
					// Append derived columns at the end
					cells.push(statAbbr);
					cells.push(diceText);
				}
				while (cells.length < header.length) cells.push("");

				const tds = cells
					.map((val, i) => {
						// Dice icons column
						if (diceColIdx.includes(i)) {
							const td = document.createElement("td");
							td.appendChild(diceFromText(val));
							return td.outerHTML;
						}

						// Label + underscores → wrap in flex so fill expands
						if (/_{3,}/.test(val)) {
							const before = val
								.replace(/_{3,}.*/, "")
								.replace(/:\s*$/, "")
								.trim();
							return `<td><div class="li-row">${
								before ? `${md2html(before)}:` : ""
							}${writeInFill()}</div></td>`;
						}

						// Empty → small write-in
						if (!val) return `<td><span class="writein"></span></td>`;

						return `<td>${md2html(val)}</td>`;
					})
					.join("");

				return `<tr>${tds}</tr>`;
			})
			.join("");

		sec.insertAdjacentHTML(
			"beforeend",
			`
        <table class="${tblClass}">
          ${thead}
          <tbody>${tbody}</tbody>
        </table>
      `
		);

		// Show legend only when augmenting the Skills table
		if (augmentSkills) {
			const legend = document.createElement("div");
			legend.className = "legend";
			legend.appendChild(makeD12());
			legend.appendChild(document.createTextNode("Proficiency"));
			legend.appendChild(makeD8());
			legend.appendChild(document.createTextNode("Ability"));
			sec.appendChild(legend);
		}

		app.appendChild(sec);
		hydrateInlineDice(sec, opts.hydrateImages);
	}

	// ---------- Mode C: Plain markdown ----------
	function renderModePlainMarkdown() {
		const items = [];
		const blocks = [];
		for (const line of lines) {
			if (!line) {
				blocks.push(writeInBlock());
				continue;
			}
			// Plain-mode bullets require "* " at line start (don’t eat inline *emphasis*)
			const m = line.match(/^\s*\*\s+(.+)$/);
			if (m) {
				// Here we ALREADY consumed "* ", so do NOT eat a leading '*' in the content.
				items.push(`<li>${renderBulletCell(m[1], false)}</li>`);
			} else {
				blocks.push(`<p${pClass ? ` class="${pClass}"` : ""}>${md2html(line)}</p>`);
			}
		}

		if (items.length) sec.insertAdjacentHTML("beforeend", `<ul>${items.join("")}</ul>`);
		if (blocks.length) sec.insertAdjacentHTML("beforeend", blocks.join(""));
		app.appendChild(sec);
		hydrateInlineDice(sec, opts.hydrateImages);
	}

	// ---------- Mode selection ----------
	const first = lines.find((l) => l && l.trim().length) || "";
	const isTwoColBullets = /^\s*\*\s*.*\|/.test(first); // "* ... | ..." (space optional) → two columns
	const isTable = !isTwoColBullets && first.includes("|");

	if (isTwoColBullets) {
		renderModeTwoColumnBullettedList();
		return;
	}
	if (isTable) {
		renderModeTable();
		return;
	}
	renderModePlainMarkdown();
}

