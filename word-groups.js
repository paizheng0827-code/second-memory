const WordGroups = (() => {
  const storageName = 'sm_word_groups_v1';
  let groups = [], selectedId = '';
  let editingId = '', draftWords = new Set(), editorPage = 0, membershipWord = '';
  const pageSize = 60;
  const get = id => groups.find(group => group.id === id);
  const selected = () => get(selectedId);

  function save(next) {
    storage.set(storageName, next);
    groups = next;
    if (!selected()) selectedId = '';
  }
  function reconcile(personal) {
    const ids = new Set(personal.map(word => word.id));
    const next = groups.map(group => {
      const wordIds = [...new Set(group.wordIds.filter(id => ids.has(id)))];
      return wordIds.length === group.wordIds.length ? group : {...group, wordIds};
    });
    if (next.some((group, index) => group !== groups[index])) save(next);
  }
  function update(next) {
    save(next);
    renderCounts();
    renderLibrary();
  }
  function filter(words) {
    const group = selected();
    if (!group) return words;
    const members = new Set(group.wordIds);
    return words.filter(word => members.has(word.id));
  }
  function options(first) {
    return `<option value="">${first}</option>` + groups.map(group =>
      `<option value="${escapeHtml(group.id)}">${escapeHtml(group.name)}（${group.wordIds.length} 词）</option>`).join('');
  }
  function renderLibraryControls(personal) {
    const group = selected();
    $('#libraryGroupFilter').innerHTML = options('全部单词');
    $('#libraryGroupFilter').value = selectedId;
    $('#editWordGroup').hidden = $('#deleteWordGroup').hidden = !group;
    $('#libraryGroupSummary').textContent = group ? `${group.wordIds.length} 个单词` : `${groups.length} 个单词组 · ${personal.length} 个单词`;
  }
  function renderPlan(id) {
    $('#planWordGroup').innerHTML = options('常规计划（新词 + 到期复习）');
    $('#planWordGroup').value = id;
  }

  function matchingWords() {
    const query = $('#wordGroupSearch').value.trim().toLowerCase();
    return personalWords().filter(word => `${word.word} ${senseMeanings(word)}`.toLowerCase().includes(query));
  }
  function renderEditorSelection() {
    $('#wordGroupSelectionCount').textContent = `已选择 ${draftWords.size} 个单词`;
  }
  function renderEditor() {
    const words = matchingWords();
    const pages = Math.max(1, Math.ceil(words.length / pageSize));
    editorPage = Math.min(editorPage, pages - 1);
    $('#wordGroupChoices').innerHTML = words.length ? words.slice(editorPage * pageSize, (editorPage + 1) * pageSize).map(word =>
      `<label class="word-group-choice"><input type="checkbox" data-member-id="${escapeHtml(word.id)}" ${draftWords.has(word.id) ? 'checked' : ''}><span><strong>${escapeHtml(word.word)}</strong><small>${escapeHtml(senseMeanings(word) || '暂无中文释义')}</small></span></label>`).join('') : '<p class="word-group-empty">没有找到匹配的单词。</p>';
    $('#wordGroupEditorPage').textContent = `${words.length} 个匹配 · ${editorPage + 1} / ${pages} 页`;
    $('#wordGroupEditorPrev').disabled = editorPage === 0;
    $('#wordGroupEditorNext').disabled = editorPage >= pages - 1;
    $('#wordGroupSelectAll').disabled = $('#wordGroupClearAll').disabled = !words.length;
    renderEditorSelection();
  }
  function openEditor(group = null, initialWord = '') {
    editingId = group?.id || '';
    draftWords = new Set(group?.wordIds || (initialWord ? [initialWord] : []));
    editorPage = 0;
    $('#wordGroupTitle').textContent = group ? '编辑单词组' : '新建单词组';
    $('#wordGroupName').value = group?.name || '';
    $('#wordGroupSearch').value = '';
    $('#wordGroupError').textContent = '';
    renderEditor();
    $('#wordGroupDialog').showModal();
    $('#wordGroupName').focus();
  }
  function saveEditor(event) {
    event.preventDefault();
    const name = $('#wordGroupName').value.trim();
    if (!name || name.length > 80 || /[\x00-\x1f]/.test(name)) {
      $('#wordGroupError').textContent = '请输入 1–80 个字符的组名。';
      return;
    }
    if (groups.some(group => group.id !== editingId && group.name.toLowerCase() === name.toLowerCase())) {
      $('#wordGroupError').textContent = '已有同名的单词组，请换一个名称。';
      return;
    }
    const id = editingId || 'group:' + Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
    const group = { id, name, wordIds: [...draftWords] };
    selectedId = id;
    libraryPage = 0;
    update(editingId ? groups.map(item => item.id === id ? group : item) : [...groups, group]);
    $('#wordGroupDialog').close();
    showToast('已保存单词组「' + name + '」。');
  }
  function openMembership(id) {
    const word = personalWords().find(item => item.id === id);
    if (!word) return;
    if (!groups.length) return openEditor(null, id);
    membershipWord = id;
    $('#wordMembershipWord').textContent = word.word;
    $('#wordMembershipChoices').innerHTML = groups.map(group => `<label class="word-group-choice"><input type="checkbox" data-membership-group="${escapeHtml(group.id)}" ${group.wordIds.includes(id) ? 'checked' : ''}><span><strong>${escapeHtml(group.name)}</strong><small>${group.wordIds.length} 词</small></span></label>`).join('');
    $('#wordMembershipDialog').showModal();
  }
  function saveMembership(event) {
    event.preventDefault();
    const checked = new Set([...$('#wordMembershipChoices').querySelectorAll('input:checked')].map(input => input.dataset.membershipGroup));
    const next = groups.map(group => ({...group, wordIds: checked.has(group.id)
      ? [...new Set([...group.wordIds, membershipWord])] : group.wordIds.filter(id => id !== membershipWord)}));
    update(next);
    $('#wordMembershipDialog').close();
    showToast('已更新单词所属分组。');
  }
  function removeWord(id) {
    const group = selected();
    if (!group || !group.wordIds.includes(id)) return;
    update(groups.map(item => item.id === group.id ? {...item, wordIds: item.wordIds.filter(wordId => wordId !== id)} : item));
    showToast('已移出单词组。');
  }
  function init() {
    const stored = storage.get(storageName, []);
    groups = Array.isArray(stored) ? stored.filter(group => group && typeof group.id === 'string' && typeof group.name === 'string' && Array.isArray(group.wordIds)) : [];
    $('#libraryGroupFilter').addEventListener('change', event => {
      selectedId = event.target.value;
      libraryPage = 0;
      renderLibrary();
    });
    $('#newWordGroup').addEventListener('click', () => openEditor());
    $('#editWordGroup').addEventListener('click', () => { if (selected()) openEditor(selected()); });
    $('#deleteWordGroup').addEventListener('click', () => {
      const group = selected();
      if (!group) return;
      $('#deleteWordGroupName').textContent = group.name;
      $('#deleteWordGroupDialog').showModal();
    });
    $('#confirmDeleteWordGroup').addEventListener('click', () => {
      const group = selected();
      if (group) {
        selectedId = '';
        libraryPage = 0;
        update(groups.filter(item => item.id !== group.id));
        showToast('已删除单词组。');
      }
      $('#deleteWordGroupDialog').close();
    });
    $('#cancelDeleteWordGroup').addEventListener('click', () => $('#deleteWordGroupDialog').close());
    $('#wordGroupSearch').addEventListener('input', () => { editorPage = 0; renderEditor(); });
    $('#wordGroupSearch').addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
    $('#wordGroupChoices').addEventListener('change', event => {
      const id = event.target.dataset.memberId;
      if (!id) return;
      if (event.target.checked) draftWords.add(id); else draftWords.delete(id);
      renderEditorSelection();
    });
    $('#wordGroupSelectAll').addEventListener('click', () => { matchingWords().forEach(word => draftWords.add(word.id)); renderEditor(); });
    $('#wordGroupClearAll').addEventListener('click', () => { matchingWords().forEach(word => draftWords.delete(word.id)); renderEditor(); });
    $('#wordGroupEditorPrev').addEventListener('click', () => { editorPage = Math.max(0, editorPage - 1); renderEditor(); });
    $('#wordGroupEditorNext').addEventListener('click', () => { editorPage++; renderEditor(); });
    $('#wordGroupForm').addEventListener('submit', saveEditor);
    $('#cancelWordGroup').addEventListener('click', () => $('#wordGroupDialog').close());
    $('#wordMembershipForm').addEventListener('submit', saveMembership);
    $('#cancelWordMembership').addEventListener('click', () => $('#wordMembershipDialog').close());
  }
  return {init, get, selected, reconcile, filter, renderLibraryControls, renderPlan, openMembership, removeWord};
})();
