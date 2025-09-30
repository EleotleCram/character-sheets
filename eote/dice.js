// Inline SVG builders (no <use>), using corrected viewBoxes.
export function makeD12() {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", "dicon");
	svg.setAttribute("viewBox", "98.360413 141.49779 14.5 15.195");
	const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
	p.setAttribute("style", "fill:none;stroke:#000;stroke-width:0.4;stroke-linejoin:miter;stroke-miterlimit:10");
	p.setAttribute(
		"d",
		"M 98.860324,146.90205 101.1607,147.64949 M 101.43863,154.83726 102.86034,152.88044 M 109.78219,154.83726 108.36048,152.88044 M 112.36049,146.90205 110.06012,147.64949 M 105.61041,141.99783 V 144.41659 M 105.61041,144.41659 110.06012,147.64949 108.36048,152.88044 H 102.86034 L 101.1607,147.64949 Z M 105.61041,141.99783 109.78219,143.35332 112.3605,146.90205 V 151.28853 L 109.78219,154.83726 105.61041,156.19275 101.43863,154.83726 98.860326,151.28853 V 146.90205 L 101.43863,143.35332 Z"
	);
	svg.appendChild(p);
	return svg;
}
export function makeD8() {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", "dicon");
	svg.setAttribute("viewBox", "106.77828 100.39321 15.317001 19.121");
	const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
	p.setAttribute("style", "fill:none;stroke:#000;stroke-width:0.4;stroke-linejoin:bevel;stroke-miterlimit:10");
	p.setAttribute(
		"d",
		"M 114.58013,100.98607 114.45658,115.07095 114.21931,118.89463 M 107.40265,111.08548 114.20309,119.01417 121.43332,111.03616 M 114.5801,100.89325 107.34267,111.04047 114.47803,115.16629 121.48462,110.99256 Z"
	);
	svg.appendChild(p);
	return svg;
}

export function diceFromText(txt) {
	const frag = document.createDocumentFragment();
	const parts = [...String(txt).matchAll(/(\d+)\s*(Proficiency|Ability)/gi)];
	parts.forEach((m, i) => {
		const count = parseInt(m[1], 10);
		const maker = m[2].toLowerCase() === "proficiency" ? makeD12 : makeD8;
		for (let k = 0; k < count; k++) frag.appendChild(maker());
		if (i < parts.length - 1) {
			const plus = document.createElement("span");
			plus.className = "dice-plus";
			plus.textContent = "+";
			frag.appendChild(plus);
		}
	});
	const span = document.createElement("span");
	span.className = "dice";
	span.appendChild(frag);
	return span;
}

