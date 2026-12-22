function createAI(fetch) {
async function askAI({ key, question, word }) {
  if (typeof key !== 'string' || typeof question !== 'string' || !key.trim() || !question.trim()) throw new Error('请输入 API 密钥和问题。');
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key.trim()}` },
    body: JSON.stringify({ model: 'gpt-6.3-astra', instructions: '你是一位耐心、准确的 SAT 英语词汇老师。用中文简洁回答问题，需要时提供英文例句。', input: `当前学习单词：${String(word).slice(0, 100)}。\n学生的问题：${question.slice(0, 5000)}` })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || `请求失败 (${response.status})`);
  return (data.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n') || '没有收到文本回复，请重试。';
}

const wordFields = ['partOfSpeech', 'phonetic', 'meaning', 'root', 'hook', 'synonyms', 'antonyms', 'forms', 'phrases', 'example', 'translation'];
const wordSchema = {
  type: 'object', additionalProperties: false, required: wordFields,
  properties: Object.fromEntries(wordFields.map(field => [field, ['synonyms', 'antonyms'].includes(field)
    ? { type: 'array', items: { type: 'string' } }
    : { type: 'string' }]))
};

async function generateWord({ key, word }) {
  if (typeof key !== 'string' || !key.trim()) throw new Error('请先输入 OpenAI API 密钥。');
  if (typeof word !== 'string' || !/^[a-zA-Z]+(?:[-'][a-zA-Z]+)*$/.test(word) || word.length > 80) throw new Error('请输入一个英文单词。');
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key.trim()}` },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      model: 'gpt-6.3-astra',
      instructions: '你是严谨的 SAT 英语词典编辑。为给定英文单词填写词条，中文解释简明准确。包含常见词性、国际音标、主要中文释义、词源或词根词缀、记忆提示、英文同义词和反义词、动词时态或其他词形变化、英文常用短语、英文例句和例句中文翻译。不要编造词源或反义词：不确定时明确写“暂无可靠信息”，没有常见同义词或反义词时返回空数组。不要把普通名词的复数误称为时态。',
      input: word,
      text: { format: { type: 'json_schema', name: 'vocabulary_entry', strict: true, schema: wordSchema } }
    })
  });
  let data;
  try { data = await response.json(); } catch { throw new Error('AI 返回的数据无法读取，请重试。'); }
  if (!response.ok) throw new Error(data.error?.message || `请求失败 (${response.status})`);
  const text = (data.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('');
  let entry;
  try { entry = JSON.parse(text); } catch { throw new Error('AI 未返回完整词条，请重试。'); }
  if (!entry || wordFields.some(field => ['synonyms', 'antonyms'].includes(field)
    ? !Array.isArray(entry[field]) || entry[field].some(item => typeof item !== 'string')
    : typeof entry[field] !== 'string' || !entry[field].trim())) throw new Error('AI 返回的词条不完整，请重试。');
  return Object.fromEntries(wordFields.map(field => [field, entry[field]]));
}
return { askAI, generateWord };
}
if (typeof module !== 'undefined') module.exports = createAI;
