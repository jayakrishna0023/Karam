// Flat faces: shown for a moment while the 3D character loads, and on devices without 3D.
// Hand-drawn people. An avatar is four small numbers: { skin, hair, color, extra }.
// mood: 0 = just woke up, 1 = smiling (took a step), 2 = beaming (full day).
const SKINS = [["#f3cdb0", "#dca582"], ["#e3b08a", "#c78c64"], ["#c98f68", "#a96f4a"], ["#a96f4a", "#875335"], ["#7c4e33", "#5d3823"]];
const HAIR_COLORS = ["#1f1720", "#3b241c", "#6b4128", "#a5713d", "#8d8a94"];
const HAIR_NAMES = ["Short", "Swept up", "Curly", "Long", "Bun", "Braid", "Long waves", "Ponytail"];
const EXTRA_NAMES = ["None", "Glasses", "Beard", "Beard and glasses", "Bindi", "Earrings"];
const OUTFIT_NAMES = ["T-shirt", "Jacket", "Kurta", "Dress", "Striped shirt", "Saree"];
const SHIRTS = [["#d0325a", "#a9234a"], ["#1769aa", "#0f5088"]];

const PARTING = "M0-33C-17-37-30-24-27 6C-23-6-8-13 0-29C8-13 23-6 27 6C30-24 17-37 0-33Z";
function hairBack(style, c) {
  if (style === 3 || style === 6) return `<path d="M-30-4C-35-46 35-46 30-4C31 18 37 38 32 54C22 61-22 61-32 54C-37 38-31 18-30-4Z" fill="${c}"/>`;
  if (style === 4) return `<circle cy="-38" r="13" fill="${c}"/><path d="M-28 4C-34-44 34-44 28 4Z" fill="${c}"/>`;
  if (style === 5 || style === 7) return `<path d="M-29 8C-34-44 34-44 29 8Z" fill="${c}"/>`;
  return "";
}
function hairFront(style, c) {
  if (style === 0) return `<path d="M-26.5 0C-32-43 32-45 26.5 0C25-10 21-16 15-19C4-13-11-15-18-19C-23-14-25-8-26.5 0Z" fill="${c}"/>`;
  if (style === 1) return `<path d="M-27 1C-33-40 0-50 19-37C31-30 29-12 27 1C25-10 21-16 16-20C5-11-9-11-17-21C-22-15-25-9-27 1Z" fill="${c}"/><path d="M-15-26Q2-19 17-30" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="2.5" stroke-linecap="round"/>`;
  if (style === 2) return `<g fill="${c}"><path d="M-27 0C-31-40 31-40 27 0C24-12 18-18 0-18S-24-12-27 0Z"/>${[[-25, -9], [-23, -19], [-16, -28], [-6, -33], [5, -33], [15, -29], [23, -20], [25, -9], [-9, -21], [2, -22], [12, -20]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5"/>`).join("")}</g>`;
  const front = `<path d="${PARTING}" fill="${c}"/>`;
  if (style === 5) return front + `<g fill="${c}">${[[28, 14, 6], [30, 24, 6.5], [31, 34, 6.5], [31, 44, 6], [30, 53, 5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g><rect x="26" y="55" width="8" height="4" rx="2" fill="#ffc83d"/>`;
  return front;
}
function head(a, mood) {
  const [skin, shade] = SKINS[a.skin] || SKINS[2], hair = HAIR_COLORS[a.color] || HAIR_COLORS[0];
  const beard = a.extra === 2 || a.extra === 3, glasses = a.extra === 1 || a.extra === 3;
  const eye = (x) => mood === 2
    ? `<path d="M${x - 5.5} 2.500q5.5-7.5 11 0" fill="none" stroke="#2a1a1a" stroke-width="2.4" stroke-linecap="round"/>`
    : `<ellipse cx="${x}" cy="1" rx="5.6" ry="4.4" fill="#fff"/><circle cx="${x}" cy="1.3" r="3.3" fill="#4a2c1c"/><circle cx="${x}" cy="1.3" r="1.6" fill="#160d0a"/><circle cx="${x + 1.2}" cy="0" r="1.1" fill="#fff"/>
       ${mood === 0 ? `<path d="M${x - 6.2} 1.200q6.2-.8 12.4 0V-4.500h-12.400z" fill="${skin}"/><path d="M${x - 6} 1.200q6-.8 12 0" fill="none" stroke="#2a1a1a" stroke-width="1.7" stroke-linecap="round"/>`
      : `<path d="M${x - 6} .2q6-7.6 12 0" fill="none" stroke="#2a1a1a" stroke-width="1.9" stroke-linecap="round"/>`}`;
  const browY = mood === 0 ? -7 : -9.5;
  const mouth = mood === 2 ? '<path d="M-10.5 16.500Q0 19.5 10.5 16.500C9.5 26 5 29.5 0 29.500S-9.5 26-10.5 16.500Z" fill="#7c2233"/><path d="M-9.5 17.200Q0 19.8 9.5 17.200L8.6 20.600Q0 23-8.6 20.600Z" fill="#fff"/><path d="M-5 27Q0 22.5 5 27Q2.5 29.5 0 29.500T-5 27Z" fill="#e0697b"/>'
    : mood === 1 ? '<path d="M-9 18.500Q0 27.5 9 18.5" fill="none" stroke="#8d2f3c" stroke-width="2.6" stroke-linecap="round"/><path d="M-10.8 17.800l2.2.5M10.8 17.800l-2.2.5" stroke="#8d2f3c" stroke-width="1.5" stroke-linecap="round"/>'
    : '<path d="M-5.5 21Q0 23.2 5.5 21" fill="none" stroke="#8d2f3c" stroke-width="2.4" stroke-linecap="round"/>';
  return `<ellipse cx="-25.5" cy="3" rx="4.5" ry="7" fill="${shade}"/><ellipse cx="25.5" cy="3" rx="4.5" ry="7" fill="${shade}"/>
    <path d="M-25.5-8C-25.5-37 25.5-37 25.5-8C25.5 14 14 34 0 34S-25.5 14-25.5-8Z" fill="${skin}"/>
    <ellipse cx="-15.5" cy="12" rx="5.5" ry="3.5" fill="#e8596f" opacity="${mood ? .32 : .16}"/><ellipse cx="15.5" cy="12" rx="5.5" ry="3.5" fill="#e8596f" opacity="${mood ? .32 : .16}"/>
    ${beard ? `<path d="M-25.5 0C-25 26-13 38 0 38S25 26 25.5 0C22 11 15 13.5 8 13.500Q0 11-8 13.500C-15 13.5-22 11-25.5 0Z" fill="${hair}"/>` : ""}
    ${eye(-10.5)}${eye(10.5)}
    <path d="M-16.5 ${browY + 1.5}q6-4 11.5-.5M5 ${browY + 1}q6-3.5 11.5.5" fill="none" stroke="${hair}" stroke-width="2.7" stroke-linecap="round"/>
    <path d="M-1 3Q-4.5 11 .5 12.5" fill="none" stroke="${shade}" stroke-width="2" stroke-linecap="round"/>${mouth}
    ${hairFront(a.hair, hair)}
    ${glasses ? '<g fill="#fff" fill-opacity=".18" stroke="#22253a" stroke-width="1.9"><circle cx="-10.5" cy="1.5" r="8.6"/><circle cx="10.5" cy="1.5" r="8.6"/><path d="M-1.9 1q1.9-1.5 3.8 0M-19 0l-6-1.500M19 0l6-1.5"/></g>' : ""}
    ${a.extra === 4 ? '<circle cy="-8" r="2.1" fill="#b3122e"/>' : ""}
    ${a.extra === 5 || a.extra === 4 ? '<circle cx="-26" cy="11.5" r="2.3" fill="#ffc83d"/><circle cx="26" cy="11.5" r="2.3" fill="#ffc83d"/>' : ""}`;
}
// Head and shoulders, for the big portraits.
function portrait(a, slot, mood) {
  const [skin, shade] = SKINS[a.skin] || SKINS[2], [shirt, fold] = SHIRTS[slot], hair = HAIR_COLORS[a.color] || HAIR_COLORS[0];
  return `<svg viewBox="-50 -54 100 118" aria-hidden="true">${hairBack(a.hair, hair)}
    <path d="M-10 24h20v24h-20z" fill="${skin}"/><path d="M-10 30Q0 41 10 30V38Q0 46-10 38Z" fill="${shade}"/>
    <path d="M-47 72C-47 52-28 46-11 43Q0 55 11 43C28 46 47 52 47 72Z" fill="${shirt}"/><path d="M-11 43Q0 55 11 43" fill="none" stroke="${fold}" stroke-width="3"/>
    ${head(a, mood)}</svg>`;
}
// Whole person with feet at 0,0, for the path. The two reach towards each other.
function walkerFigure(a, slot, mood) {
  const [skin] = SKINS[a.skin] || SKINS[2], [shirt, fold] = SHIRTS[slot], hair = HAIR_COLORS[a.color] || HAIR_COLORS[0];
  const inner = slot ? -1 : 1, up = mood === 2;
  const arm = (d, hx, hy) => `<path d="M${d * 9}-41Q${d * 15}-35 ${hx} ${hy}" fill="none" stroke="${shirt}" stroke-width="6" stroke-linecap="round"/><circle cx="${hx}" cy="${hy}" r="3.1" fill="${skin}"/>`;
  return `<ellipse cy="1" rx="14" ry="3" fill="#143d30" opacity=".3"/>
    <path d="M-5-20L-6-3M5-20L6-3" stroke="#27304f" stroke-width="7" stroke-linecap="round"/>
    <path d="M-10-1h7M3-1h7" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    <g transform="translate(0 -60) scale(.44)">${hairBack(a.hair, hair)}</g>
    <path d="M-3.5-50h7v8h-7z" fill="${skin}"/>
    ${up ? arm(-inner, -inner * 17, -55) : arm(-inner, -inner * 14, -24)}
    <path d="M-11-40Q-10-45-3.5-45.500Q0-42 3.5-45.500Q10-45 11-40L10-18Q0-15-10-18Z" fill="${shirt}"/><path d="M-10-20Q0-17 10-20" stroke="${fold}" stroke-width="2" fill="none"/>
    ${arm(inner, inner * 15.5, -26)}
    <g transform="translate(0 -60) scale(.44)">${head(a, mood)}</g>`;
}
