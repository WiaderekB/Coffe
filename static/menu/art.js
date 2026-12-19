// Public IDs are stable across backups, API clients and the guest menu.
export const gallery = {
  'Kawa i herbata': {coffee:'Owoce kawowca',beans:'Ziarna kawy',leaves:'Herbata',bergamot:'Bergamotka'},
  'Kwiaty': {flowers:'Białe kwiaty',rose:'Róża',hibiscus:'Hibiskus',lavender:'Lawenda'},
  'Owoce leśne i czerwone': {berry:'Jagody',red:'Czerwone owoce',strawberry:'Truskawki',raspberry:'Maliny',blackberry:'Jeżyny',currant:'Porzeczki',cherries:'Wiśnie',pomegranate:'Granat'},
  'Owoce z sadu': {apple:'Jabłko',pear:'Gruszka',peach:'Brzoskwinia',apricot:'Morele',plum:'Śliwka',grapes:'Winogrona',fig:'Figi'},
  'Tropiki': {mango:'Mango',pineapple:'Ananas',passion:'Marakuja',coconut:'Kokos',banana:'Banany',kiwi:'Kiwi',watermelon:'Arbuz'},
  'Cytrusy': {grapefruit:'Grejpfrut',orange:'Pomarańcza',lemon:'Cytryna',lime:'Limonka'},
  'Słodycze i przyprawy': {cocoa:'Czekolada',caramel:'Karmel',honey:'Miód',vanilla:'Wanilia',cinnamon:'Cynamon'},
  'Orzechy': {nuts:'Orzechy laskowe',almond:'Migdały',pistachio:'Pistacje'}
};
export const illustrations = Object.freeze(Object.assign({},...Object.values(gallery)));

const motifs = [
  ['strawberry',/truskaw|strawberr/], ['raspberry',/malin|raspberr/],
  ['blackberry',/jezyn|blackberr/], ['currant',/porzecz|currant/],
  ['cherries',/wisni|czeres|cherr/], ['pomegranate',/granat|pomegranate/],
  ['plum',/sliwk|plum/], ['grapes',/winogron|grape(?!fruit)/],
  ['berry',/jagod|borow|blueberr/], ['red',/czerwon\w* owoc|red fruit/],
  ['apple',/jabl|\bapple/], ['pear',/grusz|\bpear/], ['peach',/brzoskw|peach/],
  ['apricot',/morel|apricot/], ['fig',/\bfig[aiyu]?\b|\bfigs\b/],
  ['mango',/mango/], ['pineapple',/ananas|pineapple/], ['passion',/maraku|passion/],
  ['coconut',/kokos|coconut/], ['banana',/banan/], ['kiwi',/kiwi/], ['watermelon',/arbuz|watermelon/],
  ['grapefruit',/grejpfrut|grapefruit/], ['bergamot',/bergamot/], ['orange',/pomarancz|mandaryn|orange/],
  ['lime',/limonk|\blime/], ['lemon',/cytryn|lemon/], ['cocoa',/kakao|kakaow|czekolad|cacao|cocoa|chocol/],
  ['hibiscus',/hibisk|hibisc/], ['rose',/\broz(a|y|e|an\w*)\b|\brose/], ['lavender',/lawend|lavender/],
  ['almond',/migdal|marcepan|almond/], ['pistachio',/pistac/], ['nuts',/orzech|hazelnut|nutty/],
  ['caramel',/karmel|toff|caramel/], ['honey',/miod|honey/],
  ['vanilla',/wanili|vanill/], ['cinnamon',/cynamon|cinnamon/]
];

export function illustrationFor(coffee) {
  if (typeof coffee.illustration === 'string' && Object.hasOwn(illustrations,coffee.illustration)) return coffee.illustration;
  const text = (coffee.tasting_notes || '').toLowerCase().replaceAll('ł','l').normalize('NFD').replace(/\p{M}/gu,'');
  const citrus = /cytrus|cytryn|grejpfrut|bergamot|pomarancz|limonk|mandaryn|grapefruit|citrus|lemon|orange/.test(text);
  if (/herba[ct]|\btea\b|earl grey|oolong/.test(text)) return citrus ? 'bergamot' : 'leaves';
  if (/lawend|lavender/.test(text) && citrus) return 'grapefruit';
  // When several individual motifs match, prefer the first named note.
  for (const note of text.split(/[,;·•\n]/)) {
    const match = motifs.find(([,pattern])=>pattern.test(note));
    if (match) return match[0];
  }
  if (citrus) return 'orange';
  if (/\bwin[oae]\b/.test(text)) return 'grapes';
  if (/kwiat|jasmin|floral|flower|jasmine/.test(text)) return 'flowers';
  if (/lesn|berry|berries/.test(text)) return 'berry';
  if (/cukier|cukr|slodycz|bean|ziarn/.test(text)) return 'beans';
  return 'coffee';
}

// Callers only pass IDs from the local catalogue.
export function artwork(id) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 240 240');
  svg.setAttribute('aria-hidden','true');
  svg.classList.add('still-life');
  const use = document.createElementNS(ns,'use');
  use.setAttribute('href','/menu/coffee.svg#'+id);
  svg.append(use);
  return svg;
}
