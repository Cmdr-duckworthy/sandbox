// The pixel letters and panels from pixel-jet's instruments.
export const CREAM = '#f3e4cf', AMBER = '#e8b050', RED = '#d9542f', INK = '#110f1c', PANEL = '#39395a', EDGE = '#55597a', DEEP = '#242133', LABEL = '#a5a3b8', TEAL = '#5cb9b8'
let g; export const pen = c => { g = c }
const BIG = { // 5x7, one hex byte per column, low bit on top
  0: '3E5149453E', 1: '00427F4000', 2: '4261514946', 3: '2141454B31', 4: '1814127F10', 5: '2745454539', 6: '3C4A494930', 7: '0171090503', 8: '3649494936', 9: '064949291E',
  A: '7E1111117E', B: '7F49494936', C: '3E41414122', D: '7F4141221C', E: '7F49494941', F: '7F09090901', G: '3E4149497A', H: '7F0808087F', I: '00417F4100', J: '2040413F01', K: '7F08142241', L: '7F40404040', M: '7F020C027F',
  N: '7F0408107F', O: '3E4141413E', P: '7F09090906', Q: '3E4151215E', R: '7F09192946', S: '4649494931', T: '01017F0101', U: '3F4040403F', V: '1F2040201F', W: '3F4038403F', X: '6314081463', Y: '0708700807', Z: '6151494543', '.': '0060600000', ':': '0036360000', '-': '0808080808', '+': '08083E0808', ',': '0050300000', '/': '6010080403',
}
export const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h) }
export const wide = (s, k = 1) => String(s).length * 6 * k - k
export function big(s, x, y, c = CREAM, align = 0, k = 1, shadow = true) {
  s = String(s); x = Math.round(x - wide(s, k) * align / 2); y = Math.round(y); if (shadow) big(s, x + k, y + k, INK, 0, k, false)
  g.fillStyle = c
  for (const ch of s) { const d = BIG[ch]; if (d) for (let i = 0; i < 5; i++) { const b = parseInt(d.substr(i * 2, 2), 16); for (let j = 0; j < 7; j++) if (b >> j & 1) g.fillRect(x + i * k, y + j * k, k, k) } x += 6 * k }
}
export const lines = (s, n) => s.split(' ').reduce((a, w) => { const l = a.at(-1); if (l && (l + ' ' + w).length <= n) a[a.length - 1] = l + ' ' + w; else a.push(w); return a }, [])
export function panel(x, y, w, h) { px(x, y, w, h, INK); px(x + 1, y + 1, w - 2, h - 2, EDGE); px(x + 2, y + 2, w - 4, h - 4, INK); px(x + 3, y + 3, w - 6, h - 6, DEEP) }
export function key(x, y, w, h, face, on, down) { // a button with a lit top edge and a dark foot
  px(x, y, w, h, INK); px(x + 1, y + 1, w - 2, h - 2, on ? AMBER : EDGE); px(x + 2, y + 2, w - 4, h - 4, face); if (!down) { px(x + 2, y + 2, w - 4, 1, 'rgba(255,253,245,.25)'); px(x + 2, y + h - 4, w - 4, 2, 'rgba(17,15,28,.35)') }
}
const SIGNS = {
  undo: ['  #      ', ' ##      ', '#######  ', ' ##    # ', '  #     #', '        #', '       # ', '  #####  '],
  menu: ['         ', '#########', '         ', '         ', '#########', '         ', '         ', '#########'],
  photo: ['  ###    ', '#########', '#   #   #', '#  # #  #', '# #   # #', '#  # #  #', '#   #   #', '#########'],
  tilt: ['    #    ', '   ###   ', '  # # #  ', '    #    ', '    #    ', '  # # #  ', '   ###   ', '    #    '],
  lock: ['   ###   ', '  #   #  ', '  #   #  ', ' ####### ', ' ####### ', ' ### ### ', ' ####### ', ' ####### '],
  close: ['#       #', ' #     # ', '  #   #  ', '   # #   ', '    #    ', '   # #   ', '  #   #  ', ' #     # '],
}
export function sign(k, cx, cy, c = CREAM) { SIGNS[k].forEach((r, j) => { for (let i = 0; i < 9; i++) if (r[i] === '#') { px(cx - 4 + i, cy - 4 + j, 1, 1, c) } }) }
