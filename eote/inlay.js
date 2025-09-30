import { makeD12, makeD8 } from "./dice.js";

export function renderAllSkillsNarrow(app) {
  // characteristic values
  const ch = {
    Br: parseInt(document.querySelector("CharacterSheet > Characteristics > Brawn")?.textContent || "0", 10),
    Ag: parseInt(document.querySelector("CharacterSheet > Characteristics > Agility")?.textContent || "0", 10),
    Int: parseInt(document.querySelector("CharacterSheet > Characteristics > Intellect")?.textContent || "0", 10),
    Cun: parseInt(document.querySelector("CharacterSheet > Characteristics > Cunning")?.textContent || "0", 10),
    Will: parseInt(document.querySelector("CharacterSheet > Characteristics > Willpower")?.textContent || "0", 10),
    Pr: parseInt(document.querySelector("CharacterSheet > Characteristics > Presence")?.textContent || "0", 10),
  };

  // collect ranks from main Skills and track listed
  const rankMap = {};
  const listedSkills = new Set();

  const raw = (document.querySelector("CharacterSheet > Skills")?.textContent || "")
    .trim()
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  raw.shift(); // header row
  raw.forEach((line) => {
    const [skill, , rank] = line.split("|").map((s) => s.trim());
    if (!skill) return;
    listedSkills.add(skill);
    rankMap[skill] = parseInt(rank || "0", 10) || 0;
  });

  const SKILLS = [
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

  function diceFromCounts(prof, abil) {
    const span = document.createElement("span");
    span.className = "dice";
    for (let i = 0; i < prof; i++) span.appendChild(makeD12());
    if (prof && abil) {
      const plus = document.createElement("span");
      plus.className = "dice-plus";
      plus.textContent = "+";
      span.appendChild(plus);
    }
    for (let i = 0; i < abil; i++) span.appendChild(makeD8());
    return span;
  }

  const rowsHTML = SKILLS.filter(([name]) => !listedSkills.has(name))
    .map(([name, stat]) => {
      const rank = rankMap[name] || 0;
      const charVal = ch[stat] || 0;
      // Correct rule: Ability starts at characteristic; replace up to rank with Proficiency
      let abil = charVal;
      const prof = Math.min(rank, abil);
      abil = abil - prof;
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${name} <span class="muted">(${stat})</span></td><td></td>`;
      tr.lastChild.appendChild(diceFromCounts(prof, abil));
      return tr.outerHTML;
    })
    .join("");

  function makeNarrowSection() {
    const s = document.createElement("section");
    s.className = "card card-narrow";
    s.innerHTML = `
          <table class="table-narrow">
            <thead><tr><th>Skill</th><th>Dice Pool</th></tr></thead>
            <tbody>${rowsHTML}</tbody>
          </table>
        `;
    s.style.breakInside = "avoid";
    s.style.pageBreakInside = "avoid";
    return s;
  }

  const duo = document.createElement("div");
  duo.className = "inlay-duo";
  const left = makeNarrowSection();
  left.classList.add("left");
  const right = makeNarrowSection();
  right.classList.add("right");
  duo.appendChild(left);
  duo.appendChild(right);

  const fit = document.createElement("div");
  fit.className = "inlay-fit";
  fit.style.breakInside = "avoid";
  fit.style.pageBreakInside = "avoid";
  fit.appendChild(duo);
  app.appendChild(fit);

  // ===== PRE-LAYOUT FIT (with a replaceable resize listener) =====
  (function calibrateAndFit() {
    // cleanup previous listener if any
    if (window.__inlayRecompute) {
      window.removeEventListener("resize", window.__inlayRecompute);
      window.__inlayRecompute = null;
    }

    const pxPerMm = (() => {
      const probe = document.createElement("div");
      probe.style.position = "absolute";
      probe.style.left = "-10000mm";
      probe.style.top = "-10000mm";
      probe.style.width = "100mm";
      probe.style.height = "100mm";
      document.body.appendChild(probe);
      const px = probe.getBoundingClientRect().height / 100;
      probe.remove();
      return px;
    })();

    function numVar(rootCS, name, fallback) {
      const raw = rootCS.getPropertyValue(name).trim();
      const n = parseFloat(raw);
      return Number.isFinite(n) ? n : fallback;
    }

    function printablePx() {
      const cs = getComputedStyle(document.documentElement);
      const pageMarginMM = numVar(cs, "--page-margin", 7);
      const PAGE_HEIGHT_MM = 297;
      const safetyMM = 3;
      const printableMM = Math.max(0, PAGE_HEIGHT_MM - 2 * pageMarginMM - safetyMM);
      return printableMM * pxPerMm;
    }

    function setCardFontPercent(pct) {
      const val = pct + "%";
      left.style.fontSize = val;
      right.style.fontSize = val;
    }

    function recompute() {
      const rootCS = getComputedStyle(document.documentElement);
      const baseUiScale = numVar(rootCS, "--ui-scale", 1);

      fit.style.removeProperty("--ui-scale");
      setCardFontPercent(80);

      void duo.offsetHeight;
      const naturalPx = duo.getBoundingClientRect().height;
      const targetPx = printablePx();

      const need = naturalPx > 0 ? targetPx / naturalPx : 1;
      const shrink = Math.min(1, need * 0.995);
      const finalUiScale = baseUiScale * shrink;
      fit.style.setProperty("--ui-scale", String(finalUiScale));

      void duo.offsetHeight;
      let h = duo.getBoundingClientRect().height;
      if (h <= targetPx) return;

      const MIN_PCT = 55;
      const STEP = 2;
      let pct = 78;

      while (pct >= MIN_PCT) {
        setCardFontPercent(pct);
        void duo.offsetHeight;
        h = duo.getBoundingClientRect().height;
        if (h <= targetPx) return;
        pct -= STEP;
      }
      setCardFontPercent(MIN_PCT);
    }

    // save listener ref so we can remove it on next render
    window.__inlayRecompute = recompute;

    recompute();
    window.addEventListener("resize", window.__inlayRecompute);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => window.__inlayRecompute && window.__inlayRecompute());
    }
  })();
}
