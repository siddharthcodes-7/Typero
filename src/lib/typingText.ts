const british = new Map([
  ['color', 'colour'], ['favorite', 'favourite'], ['honor', 'honour'], ['neighbor', 'neighbour'],
  ['labor', 'labour'], ['flavor', 'flavour'], ['humor', 'humour'], ['behavior', 'behaviour'],
  ['rumor', 'rumour'], ['odor', 'odour'], ['harbor', 'harbour'], ['vapor', 'vapour'],
  ['center', 'centre'], ['theater', 'theatre'], ['fiber', 'fibre'], ['liter', 'litre'],
  ['counselor', 'counsellor'], ['traveler', 'traveller'], ['traveled', 'travelled'], ['traveling', 'travelling'],
  ['canceled', 'cancelled'], ['canceling', 'cancelling'], ['labeled', 'labelled'], ['labeling', 'labelling'],
  ['license', 'licence'], ['defense', 'defence'], ['offense', 'offence'], ['gray', 'grey'],
  ['jewelry', 'jewellery'], ['aluminum', 'aluminium'], ['dialog', 'dialogue'], ['catalog', 'catalogue'],
  ['organize', 'organise'], ['organizing', 'organising'], ['organization', 'organisation'],
  ['realize', 'realise'], ['realized', 'realised'], ['recognize', 'recognise'], ['recognizing', 'recognising'],
  ['analyze', 'analyse'], ['apologize', 'apologise'], ['specialize', 'specialise'],
  ['criticize', 'criticise'], ['emphasize', 'emphasise'], ['memorize', 'memorise'], ['customize', 'customise'],
  ['prioritize', 'prioritise'], ['standardize', 'standardise'], ['commercialize', 'commercialise'],
  ['characterize', 'characterise'], ['fulfill', 'fulfil'], ['enroll', 'enrol'], ['estrogen', 'oestrogen'],
  ['pediatric', 'paediatric'], ['anemia', 'anaemia'], ['anesthesia', 'anaesthesia'],
  ['airplane', 'aeroplane'], ['plow', 'plough'],
  ['mold', 'mould'], ['molding', 'moulding'], ['yogurt', 'yoghurt'], ['donut', 'doughnut'],
])

export function stripAccents(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '')
}

export function prepareWords(words: string[], britishEnglish: boolean, lazyMode: boolean) {
  if (!britishEnglish && !lazyMode) return words
  return words.map(word => {
    const converted = britishEnglish ? word.replace(/[a-z]+/gi, original => {
      const lower = original.toLowerCase()
      const base = british.get(lower) ?? (lower.endsWith('s') && british.has(lower.slice(0, -1))
        ? british.get(lower.slice(0, -1)) + 's' : lower)
      if (original === original.toUpperCase()) return base.toUpperCase()
      return original[0] === original[0].toUpperCase() ? base[0].toUpperCase() + base.slice(1) : base
    }) : word
    return lazyMode ? stripAccents(converted) : converted
  })
}
