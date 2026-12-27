/** The game's badge and lettering. Both are drawn as shapes, so they need no font and stay sharp at any size. */

/** A snarling burger breathing fire inside a ring, on a 200 by 200 square. Fill it with the "evenodd" rule. */
export const EMBLEM = [
  // The ring.
  "M100 4A96 96 0 1 1 100 196A96 96 0 1 1 100 4ZM100 15A85 85 0 1 0 100 185A85 85 0 1 0 100 15Z",
  // The top bun: a brow, a snout and fangs, with flames streaming off the back.
  "M22 94C32 88 34 80 32 68C38 71 42 71 45 68C44 58 46 50 54 42C54 48 57 51 62 50C70 38 84 31 101 31C128 31 148 45 156 64L171 78L173 90L164 88L158 106L149 88L139 88L133 101L125 89L113 90L108 100L101 91L58 96C44 98 32 98 22 94Z",
  // Its eye, nostril and sesame seeds.
  "M111 54L149 72C142 86 117 83 111 54ZM133 65.5C138 68 138 75 133 77.5C129 75 129 68 133 65.5ZM158 75L166 81L158 81Z",
  "M96 41C102 40 106 43 106 46C100 48 95 46 96 41ZM74 50C79 47 84 48 85 51C81 55 75 55 74 50ZM88 61C94 59 99 61 100 65C94 68 88 66 88 61ZM60 67C64 63 69 63 71 66C68 71 62 71 60 67ZM76 78C81 75 87 76 88 80C83 83 77 83 76 78Z",
  // The patty, with cheese running off it.
  "M26 104L98 98L106 109L92 112L84 126L75 114L30 118C25 114 24 108 26 104Z",
  // Fire.
  "M98 119C112 119 120 108 134 109C148 110 154 119 178 106C174 122 162 127 150 125C158 130 166 130 172 128C162 141 142 137 130 129C120 123 110 126 98 119Z",
  // The bottom bun, hanging open as a jaw.
  "M32 125L72 122L84 135L95 126L102 137L111 131L117 143L127 137L131 149L143 141L146 153C134 167 114 173 92 171C62 168 38 150 32 125Z",
].join("");

/** Letters 100 tall, and how wide each is. */
const letters: Record<string, [width: number, path: string]> = {
  K: [82, "M0 0H24V38L50 0H80L46 48L82 100H52L24 60V100L12 91L0 100Z"],
  O: [80, "M18 0H62L80 18V82L62 100H18L0 82V18ZM24 28V72L30 78H50L56 72V28L50 22H30Z"],
  M: [96, "M0 0H24L48 40L72 0H96V100L84 91L72 100V44L48 80L24 44V100L12 91L0 100Z"],
  B: [78, "M0 0H58L74 14V38L64 49L78 62V86L62 100H0ZM24 20V40H46L51 35V25L46 20ZM24 59V80H48L54 74V65L48 59Z"],
  E: [66, "M0 0H66L58 22H24V39H54L48 59H24V78H58L66 100H0Z"],
  A: [84, "M30 0H54L84 100L70 91L58 100L54 80H30L26 100L14 91L0 100ZM42 26L35 60H49Z"],
  L: [64, "M0 0H24V78H54L64 100H0Z"],
};

const INK = "#1e1138";
const gold = (id: string, height: number) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${height}"><stop stop-color="#fff2b0"/><stop offset=".48" stop-color="#ffb238"/><stop offset=".52" stop-color="#f08a1c"/><stop offset="1" stop-color="#ffd15c"/></linearGradient>`;

/** The badge as a picture of its own, for the menu and the browser tab. */
export const emblemSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" aria-hidden="true"><defs>${gold("badge", 200)}</defs><circle cx="100" cy="100" r="99" fill="${INK}"/><path fill="url(#badge)" fill-rule="evenodd" d="${EMBLEM}"/></svg>`;

/** The game's name in the badge's gold. */
export const wordmarkSvg = ((): string => {
  let x = 0;
  let shapes = "";
  let solid = "";
  for (const letter of "KOMBO MEAL") {
    const found = letters[letter];
    // Its slanted side leaves a gap after the E.
    if (letter === "A") x -= 12;
    if (found) {
      const at = `<path transform="translate(${x})" d="`;
      shapes += `${at}${found[1]}"/>`;
      // Without the holes, so nothing behind the name shows through it.
      solid += `${at}${found[1].split("Z")[0]}Z"/>`;
    }
    x += found ? found[0] + 9 : 30;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-13 -13 ${x + 17} 132" aria-hidden="true"><defs>${gold("name", 100)}</defs>`
    + `<g fill="${INK}" stroke="${INK}" stroke-width="24" stroke-linejoin="round"><g transform="translate(0 6)">${solid}</g>${solid}</g>`
    + `<g fill="url(#name)" fill-rule="evenodd">${shapes}</g></svg>`;
})();
