window.__savedLookup = [];
window.desktop = {
  onOcrResult(callback) { window.__ocrCallback = callback; },
  lookupInitial: async () => ({ text: 'pharmacy', status: '' }),
  queryDictionary: async term => term === 'pharmacy' ? { found: true, kind: 'word', id: 'sat:pharmacy', word: 'pharmacy', phonetic: '/ˈfɑːməsi/', meaning: 'n：药房；药剂学' } : term === 'triennial' ? { found: true, kind: 'word', word: 'triennial', meaning: '每三年的' } : { found: false, kind: 'unknown', word: term, meaning: '', suggestions: term === 'trienniall' ? ['triennial'] : [] },
  saveLookup: async payload => { window.__savedLookup.push(payload); return { message: '已加入「我的词库 → 已保存」。' }; },
  closeLookup() {}
};
