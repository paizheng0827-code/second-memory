// SAT transition practice. Entries describe a particular use of each expression.
const TransitionPractice = (() => {
  const groups = [
    { name: '相似', description: '指出两件事共有的特点，或引出同样适用的观点。', words: [
      ['similarly', '同样地'], ['likewise', '同样地'], ['in the same way', '以同样的方式'],
      ['in a similar fashion', '以类似方式'], ['by the same token', '基于同样的道理'],
      ['in much the same way', '以大致相同的方式'], ['equally', '同样地'], ['correspondingly', '相应地', 'The first survey found a pattern. Correspondingly, the second survey showed the same pattern.'],
      ['in parallel', '以相似方式'], ['analogously', '以类比的方式'], ['along similar lines', '沿着类似思路'],
      ['in a like manner', '以相似方式'], ['in the same vein', '沿着同样的思路'], ['just as', '正如'],
      ['much like', '与……十分相似'], ['as with', '与……情况相同'], ['so too', '……也是如此'],
      ['as is the case with', '正如……的情况'], ['just as … so …', '正如……，……也一样']
    ] },
    { name: '对比', description: '引出差异、相反方向、替代方案或对前述观点的修正。', words: [
      ['however', '然而', 'The eastern coast is wet. However, the western coast is dry.'],
      ['conversely', '相反地'], ['in contrast', '相比之下，形成反差'], ['by contrast', '与之相反'],
      ['on the contrary', '恰恰相反'], ['on the other hand', '另一方面'], ['alternatively', '作为另一种选择'],
      ['instead', '取而代之'], ['rather', '而是', 'The object is not a tool. Rather, it is a decorative carving.'],
      ['rather than', '而不是'], ['whereas', '而，反之'], ['while', '而，两者不同', 'The first species is nocturnal, while the second is active during the day.'],
      ['unlike', '不同于'], ['as opposed to', '与……相对'], ['contrary to', '与……相反'],
      ['in contrast to', '与……形成反差'], ['in opposition to', '与……相反'], ['in contradistinction to', '与……截然不同'],
      ['on the flip side', '另一方面'], ['in place of', '代替'], ['otherwise', '在其他情况下', 'The two samples have different colors. Otherwise, they are identical.'],
      ['but', '但是'], ['inversely', '反向地'], ['diametrically opposed to', '与……截然相反'],
      ['as an alternative', '作为另一种选择'], ['in lieu of', '代替'], ['contrariwise', '相反地'],
      ['on one hand … on the other hand', '一方面……另一方面'], ['meanwhile', '与之相比，另一个方面', 'The first experiment produced clear results. Meanwhile, the second experiment yielded uncertain results.'],
      ['in fact', '事实上，纠正前面的观点', 'The animal was thought to be extinct. In fact, it survives in a remote valley.'], ['actually', '其实，纠正前面的判断', 'The object was assumed to be ceramic. Actually, it is made of stone.']
    ] },
    { name: '让步', description: '承认一个事实、限制或预期，随后指出即使如此仍然成立的结论。', words: [
      ['nevertheless', '尽管如此'], ['nonetheless', '尽管如此'], ['even so', '即便如此'],
      ['despite this', '尽管如此'], ['in spite of this', '尽管如此'], ['still', '即便如此', 'The route was difficult. Still, the team completed it.'],
      ['yet', '然而，尽管如此', 'The evidence was limited, yet the results were convincing.'],
      ['although', '尽管'], ['though', '尽管，不过'], ['even though', '即使，尽管'],
      ['even if', '即使'], ['despite', '尽管'], ['in spite of', '尽管'], ['notwithstanding', '尽管'],
      ['admittedly', '诚然，不可否认'], ['granted', '诚然'], ['to be sure', '确实，诚然'],
      ['of course', '当然，承认这一点', 'Of course, the small sample limits the study. Even so, the findings deserve attention.'],
      ['all the same', '尽管如此'], ['regardless', '无论如何'], ['regardless of', '不论'],
      ['be that as it may', '即便如此'], ['with that said', '话虽如此'], ['that said', '话虽如此'],
      ['having said that', '话虽如此'], ['even then', '即便在那种情况下'], ['at any rate', '无论如何'],
      ['in any case', '无论如何'], ['in any event', '无论如何'], ['for all that', '尽管如此'],
      ['much as', '尽管'], ['however', '尽管如此', 'The instructions were complex. However, everyone completed the task.'],
      ['while', '尽管', 'While the method is expensive, its accuracy makes it worthwhile.'],
      ['at the same time', '与此同时，也承认另一面', 'The plan is ambitious. At the same time, its limitations must be acknowledged.']
    ] },
    { name: '时间递进', description: '表示时间先后、同时发生、步骤推进，或继续补充并推进论述。', words: [
      ['initially', '最初'], ['at first', '起初'], ['first', '首先'], ['first of all', '首先'],
      ['to begin with', '首先'], ['at the outset', '起初'], ['originally', '最初'], ['formerly', '从前'],
      ['previously', '此前'], ['beforehand', '事先'], ['before that', '在此之前'], ['prior to', '在……之前'],
      ['earlier', '较早之前'], ['previous to', '在……之前'], ['hitherto', '迄今为止'], ['thus far', '到目前为止'], ['so far', '到目前为止'],
      ['then', '然后', 'The researchers collected the samples. Then, they analyzed them.'],
      ['next', '接下来'], ['second', '第二，接下来'], ['secondly', '其次'], ['afterward', '随后'],
      ['afterwards', '随后'], ['thereafter', '此后'], ['subsequently', '随后'], ['later', '后来'],
      ['following that', '随后'], ['soon after', '不久之后'], ['shortly thereafter', '此后不久'],
      ['thereupon', '随即'], ['from then on', '从那时起'], ['henceforth', '此后'], ['in due course', '在适当时候，最终'],
      ['eventually', '最终'], ['ultimately', '最终', 'Eventually, the plant matured. Ultimately, it produced seeds.'],
      ['finally', '最后'], ['lastly', '最后'], ['at last', '终于'], ['in the end', '最终'],
      ['meanwhile', '与此同时', 'The assistant recorded the readings. Meanwhile, the researcher prepared the next sample.'], ['in the meantime', '在此期间'], ['simultaneously', '同时'],
      ['concurrently', '同时'], ['at the same time', '同时', 'The birds feed. At the same time, their chicks remain in the nest.'],
      ['during this time', '在这段时间'], ['as this occurred', '在此期间'], ['while', '当……时', 'While the solution cooled, the scientist recorded the data.'],
      ['when', '当……时'], ['once', '一旦，……以后'], ['since', '自从，自……以来', 'Since the museum opened, thousands of visitors have toured it.'], ['as', '当……时', 'As the sun rose, the temperature increased.'], ['until then', '直到那时'], ['by then', '到那时'],
      ['at this point', '此时'], ['as of now', '截至目前'], ['over time', '随着时间推移'],
      ['in the long run', '从长远来看'], ['in the interim', '在此期间'], ['in the interim period', '在过渡期内'],
      ['furthermore', '此外，进一步'], ['moreover', '而且，进一步'], ['additionally', '此外'],
      ['in addition', '此外'], ['in addition to', '除……之外还'], ['also', '也，此外'], ['further', '此外'], ['besides', '此外'],
      ['what is more', '更进一步'], ['on top of that', '除此之外'], ['another', '另一个，追加一点'],
      ['not only … but also', '不仅……而且'], ['as well', '此外，也'], ['as well as', '以及'],
      ['and', '并且'], ['to add to this', '在此基础上补充'], ['above all', '尤其重要的是，进一步强调'], ['for one thing', '其一'], ['for another', '其二']
    ] },
    { name: '因果', description: '说明产生结果的原因、由前文推导出的结论，或行动的目的。', words: [
      ['therefore', '因此'], ['thus', '因此'], ['hence', '因此'], ['consequently', '结果是'],
      ['accordingly', '因此，相应地'], ['as a result', '结果，因此'], ['as a consequence', '因此'],
      ['for this reason', '出于这个原因'], ['because of this', '由于这个原因'], ['due to this', '因此'],
      ['owing to this', '由于这一点'], ['on account of', '由于'], ['as a direct result', '直接导致'],
      ['as such', '因此，基于这种身份或性质', 'Ari is the project coordinator. As such, she schedules the meetings.'],
      ['in consequence', '因此'], ['so', '所以'], ['then', '那么，因而', 'If the material is porous, then water can pass through it.'],
      ['in turn', '进而，引发下一结果', 'Warmth increased evaporation. This, in turn, reduced the water level.'],
      ['thereby', '从而'], ['by doing so', '通过这样做'], ['in doing so', '在这样做的过程中，从而'], ['to this end', '为此'], ['to that end', '为此'], ['on this basis', '基于此'],
      ['for that purpose', '为此目的'], ['for this purpose', '出于这个目的'], ['with this in mind', '考虑到这一点'],
      ['so that', '以便，因此'], ['in order to', '为了'], ['because', '因为'], ['since', '由于', 'Since the specimens were fragile, the researchers handled them carefully.'],
      ['as', '因为', 'As the site was remote, the researchers carried extra supplies.'],
      ['given that', '鉴于'], ['seeing that', '鉴于'], ['considering that', '考虑到'], ['in view of', '鉴于'],
      ['in light of', '鉴于'], ['inasmuch as', '由于'], ['for', '因为', 'The plants were moved indoors, for the temperature was dropping.'],
      ['thanks to', '多亏，由于'], ['due to', '由于'], ['owing to', '由于'], ['because of', '由于'],
      ['in response to', '作为对……的回应'], ['as a result of', '由于'], ['resulting in', '导致'], ['otherwise', '否则，将导致另一结果', 'The door must remain closed. Otherwise, the temperature will rise.'],
      ['leading to', '导致'], ['for these reasons', '由于这些原因'], ['in this way', '以这种方式，从而']
    ] },
    { name: '解释', description: '具体说明、举例、重述、强调、证实或概括前文的观点。', words: [
      ['for example', '例如'], ['for instance', '例如'], ['to illustrate', '举例说明'], ['as an illustration', '作为例证'],
      ['such as', '例如'], ['including', '包括，例如'], ['namely', '即'], ['that is', '也就是说'],
      ['that is to say', '也就是说'], ['i.e.', '即'], ['e.g.', '例如'], ['in other words', '换句话说'],
      ['to put it another way', '换一种说法'], ['put differently', '换句话说'], ['to rephrase', '换言之'],
      ['in simpler terms', '简单来说'], ['to clarify', '澄清一下'], ['specifically', '具体而言'],
      ['more specifically', '更具体地说'], ['in particular', '尤其，具体而言'], ['particularly', '尤其'],
      ['especially', '尤其'], ['notably', '值得注意的是'], ['not least', '尤其'], ['in fact', '事实上，进一步证实', 'The cave is unusually deep. In fact, it extends more than a kilometer underground.'],
      ['indeed', '的确，进一步证实'], ['actually', '实际上', 'The insect is very small. Actually, it measures just two millimeters.'],
      ['as a matter of fact', '事实上'], ['in reality', '实际上'], ['in effect', '实质上'],
      ['essentially', '本质上'], ['in essence', '本质上'], ['in practice', '在实际应用中'],
      ['in principle', '原则上'], ['after all', '毕竟，解释前述判断', 'The result is unsurprising. After all, the team had predicted it.'], ['in this respect', '在这一方面'], ['in this regard', '在这方面'],
      ['to explain', '具体解释'], ['as evidence', '作为证据'], ['as proof', '作为证据'],
      ['a case in point', '恰当的例子'], ['to exemplify', '例如'], ['to be precise', '准确来说'],
      ['more precisely', '更准确地说'], ['to be exact', '确切地说'], ['in short', '简而言之'],
      ['in brief', '简而言之'], ['in sum', '总而言之'], ['in summary', '总而言之'],
      ['to summarize', '总结而言'], ['to sum up', '总而言之'], ['in conclusion', '最后总结'], ['to conclude', '总结而言'],
      ['on the whole', '总体而言'], ['overall', '总体而言'], ['all in all', '总而言之'],
      ['taken together', '综合来看'], ['in general', '总体而言'], ['generally speaking', '一般而言'],
      ['broadly speaking', '广义上说'], ['in a nutshell', '简而言之'],
      ['undoubtedly', '毫无疑问，用于强调'], ['certainly', '确实，用于强调'], ['as noted', '如前所述']
    ] },
    { name: '相比较', description: '以另一对象、数量或标准为参照进行比较，可以比较高低、大小和相对程度。', words: [
      ['by comparison', '相比较而言'], ['in comparison', '相比之下'], ['in comparison with', '与……相比'],
      ['compared with', '与……相比'], ['compared to', '与……相比'], ['as compared with', '与……相比'],
      ['as compared to', '与……相比'], ['relative to', '相对于'], ['in relation to', '相对于'],
      ['comparatively', '相对而言'], ['relatively', '相对地'], ['in relative terms', '相对而言'],
      ['in comparative terms', '从比较角度看'], ['against', '与……相比', 'Against the earlier estimate, the new figure is quite low.'],
      ['vis-à-vis', '相对于'], ['in proportion to', '与……成比例，相对于'],
      ['commensurate with', '与……相称'], ['as much as', '与……一样多', 'The second tank holds as much as the first.'], ['as little as', '与……一样少', 'The smaller model uses as little as the original model.'],
      ['as … as', '与……一样……'], ['more than', '比……更多'], ['less than', '比……更少'],
      ['rather more', '比较而言更多'], ['all the more', '相比之下更加'],
      ['to a greater extent', '在更大程度上'], ['to a lesser extent', '在较小程度上'],
      ['in contrast with', '与……相比', 'In contrast with the baseline, the revised value is ten percent higher.']
    ] }
  ];

  // A phrase may have multiple uses. Use the supplied context when it appears in two groups.
  const entries = groups.flatMap(group => group.words.map(([term, meaning, context]) => ({ term, meaning, context, category: group.name })));
  const shuffle = items => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };

  function init() {
    const view = document.getElementById('transitionsView');
    if (!view) return;
    const $ = selector => view.querySelector(selector);
    let queue = [], answers = [], mistakes = [], category = 'all', quizPanel = 'Setup';

    $('#transitionCount').textContent = `${new Set(entries.map(entry => entry.term)).size} 个连接词与短语 · ${entries.length} 种用法`;
    const filters = $('#transitionFilters');
    filters.innerHTML = ['all', ...groups.map(group => group.name)].map(name => `<button type="button" data-transition-filter="${name}" aria-pressed="${name === 'all'}" class="${name === 'all' ? 'active' : ''}">${name === 'all' ? '全部' : name}</button>`).join('');
    function renderList() {
      const query = $('#transitionSearch').value.trim().toLowerCase();
      const visible = entries.filter(entry => (category === 'all' || entry.category === category) && `${entry.term} ${entry.meaning}`.toLowerCase().includes(query));
      $('#transitionList').innerHTML = groups.filter(group => visible.some(entry => entry.category === group.name)).map(group => `<section class="transition-group"><h3>${group.name} <small>${visible.filter(entry => entry.category === group.name).length} 种</small></h3><p>${group.description}</p><div class="transition-words">${visible.filter(entry => entry.category === group.name).map(entry => `<div><strong>${escapeHtml(entry.term)}</strong><span>${escapeHtml(entry.meaning)}</span>${entry.context ? `<small>${escapeHtml(entry.context)}</small>` : ''}</div>`).join('')}</div></section>`).join('') || '<p class="transition-note">没有匹配的连接词。</p>';
    }
    filters.addEventListener('click', event => {
      const button = event.target.closest('[data-transition-filter]');
      if (!button) return;
      category = button.dataset.transitionFilter;
      filters.querySelectorAll('button').forEach(item => {
        item.classList.toggle('active', item === button);
        item.setAttribute('aria-pressed', String(item === button));
      });
      renderList();
    });
    $('#transitionSearch').addEventListener('input', renderList);
    renderList();

    const setPanel = panel => {
      for (const name of ['Study', 'Setup', 'Play', 'Result']) $(`#transition${name}`).hidden = name !== panel;
      if (panel !== 'Study') quizPanel = panel;
      view.querySelectorAll('[data-transition-tab]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.transitionTab === (panel === 'Study' ? 'Study' : 'Setup'))));
    };
    const renderQuestion = () => {
      const question = queue[answers.length];
      if (!question) return finish();
      $('#transitionProgress').textContent = `第 ${answers.length + 1} / ${queue.length} 题 · 答对 ${answers.filter(answer => answer.correct).length}`;
      $('#transitionPrompt').textContent = question.term;
      $('#transitionContext').hidden = !question.context;
      $('#transitionContext').textContent = question.context || '';
      $('#transitionOptions').innerHTML = groups.map(group => `<button class="quiz-option" type="button" data-transition-answer="${group.name}">${group.name}</button>`).join('');
      $('#transitionFeedback').textContent = '';
      $('#transitionNext').hidden = true;
    };
    function start(questions) {
      queue = shuffle(questions); answers = []; mistakes = [];
      setPanel('Play'); renderQuestion();
    }
    function finish() {
      setPanel('Result');
      const correct = answers.filter(answer => answer.correct).length;
      $('#transitionSummary').textContent = `答对 ${correct} / ${answers.length} 题${answers.length ? ` · 正确率 ${Math.round(correct / answers.length * 100)}%` : ''}${answers.length < queue.length ? ` · 未答 ${queue.length - answers.length} 题` : ''}`;
      $('#transitionMistakes').innerHTML = mistakes.length ? mistakes.map(({ question, selected }) => `<div class="transition-review"><strong>${escapeHtml(question.term)}</strong><span>你的选择：${escapeHtml(selected)}　正确：${question.category}</span><small>${escapeHtml(question.meaning)}${question.context ? ' · ' + escapeHtml(question.context) : ''}</small></div>`).join('') : '<p>本轮没有答错的题目。</p>';
      $('#transitionRetry').hidden = !mistakes.length;
    }
    view.querySelectorAll('[data-transition-tab]').forEach(button => button.addEventListener('click', () => {
      if (button.dataset.transitionTab === 'Study') setPanel('Study');
      else setPanel(quizPanel);
    }));
    $('#transitionStart').addEventListener('click', () => {
      const count = Number($('#transitionQuestionCount').value) || entries.length;
      start(shuffle(entries).slice(0, count));
    });
    $('#transitionOptions').addEventListener('click', event => {
      const button = event.target.closest('[data-transition-answer]');
      if (!button || button.disabled || $('#transitionNext').hidden === false) return;
      const question = queue[answers.length], selected = button.dataset.transitionAnswer;
      const correct = selected === question.category;
      answers.push({ question, selected, correct });
      if (!correct) mistakes.push({ question, selected });
      $('#transitionOptions').querySelectorAll('button').forEach(option => {
        option.disabled = true;
        option.classList.toggle('correct', option.dataset.transitionAnswer === question.category);
        option.classList.toggle('wrong', option === button && !correct);
      });
      $('#transitionFeedback').textContent = `${correct ? '答对了！' : '正确答案：' + question.category + '。'} ${question.term} — ${question.meaning}。${groups.find(group => group.name === question.category).description}`;
      $('#transitionNext').textContent = answers.length === queue.length ? '查看总结' : '下一题 →';
      $('#transitionNext').hidden = false;
    });
    $('#transitionNext').addEventListener('click', renderQuestion);
    $('#transitionQuit').addEventListener('click', finish);
    $('#transitionRetry').addEventListener('click', () => start(mistakes.map(item => item.question)));
    $('#transitionReset').addEventListener('click', () => { queue = []; setPanel('Setup'); });
    setPanel('Study');
  }
  return { groups, entries, init };
})();
if (typeof module !== 'undefined') module.exports = TransitionPractice;
