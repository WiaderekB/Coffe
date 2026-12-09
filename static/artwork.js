// A stable visual identity generated from existing coffee data, including offline.
const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function identity(coffee) {
  const key=String(coffee.id ?? coffee.name ?? 'coffee');
  let hash=2166136261;
  for (const char of key) hash=Math.imul(hash^char.codePointAt(0),16777619)>>>0;
  const words=(coffee.name || '').match(/[\p{L}\p{N}]+/gu)?.filter(w=>!['demo','coffee','kawa'].includes(w.toLowerCase())) || [];
  const initials=words.length > 1 ? words[0][0]+words.at(-1)[0] : (words[0] || 'K').slice(0,2);
  return {hash,initials:initials.toLocaleUpperCase('pl')};
}
const motifs=[
  '<path d="m-22 8 12-16m0 16L2-8m0 16L14-8m0 16L26-8"/>',
  '<path d="M-24 8a24 24 0 0 1 48 0M-16 8a16 16 0 0 1 32 0M-8 8a8 8 0 0 1 16 0"/>',
  '<circle cx="-18" cy="-4" r="3"/><circle cx="0" cy="-4" r="3"/><circle cx="18" cy="-4" r="3"/><circle cx="-9" cy="7" r="3"/><circle cx="9" cy="7" r="3"/>',
  '<path d="M-26-5q9-9 18 0t18 0t18 0M-26 7q9-9 18 0t18 0t18 0"/>',
  '<path d="m0-12 3 8 9-3-5 7 5 7-9-3-3 8-3-8-9 3 5-7-5-7 9 3z"/>',
  '<ellipse cx="-11" cy="0" rx="8" ry="12" transform="rotate(25)"/><path d="M-10-10q-8 10-2 20"/><ellipse cx="14" cy="0" rx="8" ry="12" transform="rotate(-20)"/><path d="M13-10q-5 10 2 20"/>',
  '<path d="M-20-10h16v16h-16zm24 4h16v16H4z"/>',
  '<path d="m-26 8 14-17 14 17M-3 8l13-17L26 8"/>'
];
export function coffeeArtwork(coffee) {
  const {hash,initials}=identity(coffee);
  const paper=['#e6dfcd','#34483c','#b9ac94'][hash%3];
  const seam=hash%3 === 1 ? '#c7cebd' : '#34483c';
  const lean=(hash%7)-3;
  const round=hash%3 === 0 ? 2 : hash%3 === 1 ? 14 : 32;
  return `<svg class="coffee-art" viewBox="0 0 160 190" width="160" height="190" aria-hidden="true" focusable="false"><ellipse cx="80" cy="177" rx="49" ry="5" fill="#18271f" opacity=".1"/><g transform="rotate(${lean} 80 96)"><path d="M38 20h84l-4 18 10 124q-48 12-96 0L42 38z" fill="${paper}" stroke="#273c30" stroke-width="1.5"/><path d="m42 38-4 117 8 9M118 38l4 117-8 9" stroke="${seam}" stroke-width="1" opacity=".28" fill="none"/><path d="M38 20h84v12H38z" fill="${seam}"/><path d="M44 25h72" stroke="${paper}" opacity=".5" stroke-width="1"/><path d="M47 42h66" stroke="${seam}" opacity=".4" stroke-width="1.5"/><rect x="43" y="61" width="74" height="85" rx="${round}" fill="var(--coffee-color)"/><text x="80" y="98" text-anchor="middle" fill="#18271f" font-family="system-ui,sans-serif" font-size="25" font-weight="650" letter-spacing="-1">${escape(initials)}</text><g transform="translate(80 123)" fill="none" stroke="#18271f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".7">${motifs[(hash>>>4)%motifs.length]}</g><circle cx="80" cy="51" r="3" fill="none" stroke="${seam}" opacity=".5"/></g></svg>`;
}
