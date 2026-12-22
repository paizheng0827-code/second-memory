const appleRow = { id: 123, word: 'apple', phonetic: 'ˈæpəl', translation: 'n. 苹果', definition: 'a round fruit', pos: '', collins: 5, oxford: 1, tag: '', bnc: 2446, frq: 2695, exchange: 's:apples', detail: '', audio: '', rarity: 'common', sat: 0, roots: [], satExtra: null, wordnetSenses: [{pos:'n',gloss:'fruit with red or yellow skin',synonyms:['orchard apple'],antonyms:[],examples:['an apple a day']}] };
window.__dictionaryReplies = [];
window.desktop = {
  onDictionaryRequest(callback) { window.__dictionaryCallback = callback; },
  dictionaryReply(reply) { window.__dictionaryReplies.push(reply); },
  onCaptureSettingsStatus() {},
  getCaptureSettings: async () => ({ screenshotEnabled: true, selectionEnabled: false, shortcut: 'CommandOrControl+Shift+X', shortcutRegistered: true, selectionState: 'off', supported: true }),
  startCapture: async () => ({ ok: true }),
  exactLargeDictionary: async query => query.toLowerCase() === 'apple' ? appleRow : null,
  searchLargeDictionary: async payload => ({ rows: payload.level === 'sat' ? [] : [appleRow], hasMore: payload.page === 0, page: payload.page, meta: { total: 770610, sat: 4434 } })
};
