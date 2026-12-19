import {illustrationFor} from './art.js';

// Treat tasting notes as suggestions of flavour, never as ingredients or ratings.
const families = [
  ['tea', 'Herbata', /herbac|herbat|\btea\b|earl grey|oolong/],
  ['plum', 'Ciemne owoce', /sliwk|winogron|plum|grape(?!fruit)/],
  ['berry', 'Owoce leśne', /jagod|borow|porzeczk|jezyn|malin|truskaw|berry|berries|currant/],
  ['fruit', 'Owoce', /owoc|granat|figa|figi|kiwi|banan|kokos|pomegranate|coconut|pineapple|passion|watermelon|wisni|czeres|brzoskw|morel|mango|ananas|jablk|grusz|maraku|arbuz|melon|cherr|\bfruit|peach/],
  ['flower', 'Kwiaty', /kwiat|lawend|jasmin|roza|rozany|hibisk|bez lilak|floral|flower|lavender|jasmine/],
  ['citrus', 'Cytrusy', /cytrus|cytryn|grejpfrut|bergamot|pomarancz|limonk|mandaryn|grapefruit|citrus|lemon|orange/],
  ['cocoa', 'Kakao', /kakao|kakaow|czekolad|cacao|cocoa|chocol/],
  ['nuts', 'Orzechy', /orzech|migdal|pistac|nutty|hazelnut|almond/],
  ['sweet', 'Słodycz', /karmel|toffi|miod|wanili|cukier|cukr|marcepan|caramel|honey|vanill/],
  ['spice', 'Przyprawy', /cynamon|cinnamon|kardamon|przypraw/],
  ['wine', 'Nuty winne', /\bwin(o|a|ne|na|ny|e)\b/]
];

function fold(value) {
  return value.toLowerCase().replaceAll('ł','l').normalize('NFD').replace(/\p{M}/gu,'');
}

export function profile(coffee) {
  const notes = (coffee.tasting_notes || '').split(/[,;·•\n]/).map(s=>s.trim()).filter(Boolean);
  const text = fold(notes.join(' '));
  const matches = families.filter(([,,pattern])=>pattern.test(text));
  const has = key=>matches.some(([family])=>family===key);
  const art = illustrationFor(coffee);
  const specificFruit = has('berry') || has('plum') || has('citrus');
  const labels = matches.filter(([key])=>key!=='fruit' || !specificFruit)
    .slice(0,2).map(([key,label])=>key==='cocoa' && /czekolad|chocol/.test(text) ? 'Czekolada' : label);
  const taste = labels.length===2 ? labels[0]+' i '+labels[1].toLowerCase() : labels[0];
  const description = coffee.description?.trim().split('\n')[0] || '';
  const intro = description.match(/^.+?[.!?](?=\s+\p{Lu})/u)?.[0] || description;
  const origin = [coffee.country, coffee.region].filter(Boolean).join(' · ');
  const caption = taste || coffee.country || 'Kawa';
  const fallback = [coffee.roaster,taste ? origin : coffee.region,coffee.variety,coffee.process,coffee.roast].filter(s=>s && s!==caption && s!==coffee.name);
  return {notes, art, caption, intro:intro || fallback.shift() || '', origin,
    footer:notes.length ? notes.join('  ·  ') : fallback.join('  ·  ')};
}
