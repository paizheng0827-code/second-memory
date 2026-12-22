const quizStorage = new Map([['sm_saved_ids', JSON.stringify(['lucid', 'ephemeral', 'candid', 'mitigate', 'resilient'])]]);
Object.defineProperty(window, 'localStorage', { value: {
  getItem: key => quizStorage.get(key) ?? null,
  setItem: (key, value) => quizStorage.set(key, value)
} });
