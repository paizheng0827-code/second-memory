// The Windows icon and the animated character share the same drawing.
function starMonsterSVG() {
  const eye = (x, flip) => `
    <g transform="translate(${x} 123)">
      <g class="open-eye">
        <ellipse rx="32" ry="35" fill="#423580"/>
        <ellipse cy="1" rx="29" ry="31" fill="#fff8e4"/>
        <g class="pupil">
          <ellipse cx="${flip*2}" rx="22" ry="25" fill="url(#iris)"/>
          <circle cx="-6" cy="-10" r="7.8" fill="#fffeef"/>
          <circle cx="9" cy="7" r="3.7" fill="#b2f7ff"/>
        </g>
      </g>
      <path class="happy-eye" d="M-20 5Q0 -22 20 5" fill="none" stroke="#241c51" stroke-width="9" stroke-linecap="round" opacity="0"/>
      <path class="sleep-eye" d="M-20 -2Q0 15 20 -2" fill="none" stroke="#241c51" stroke-width="8" stroke-linecap="round" opacity="0"/>
    </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="512" height="512" aria-hidden="true">
    <defs>
      <radialGradient id="fur" cx=".43" cy=".18" r=".84">
        <stop stop-color="#beccff"/><stop offset=".34" stop-color="#9394ff"/><stop offset=".76" stop-color="#6b62df"/><stop offset="1" stop-color="#40379e"/>
      </radialGradient>
      <linearGradient id="horn" x2=".22" y2="1">
        <stop stop-color="#fff9c9"/><stop offset=".48" stop-color="#ffdc73"/><stop offset="1" stop-color="#f59647"/>
      </linearGradient>
      <linearGradient id="iris" x2=".18" y2="1">
        <stop stop-color="#101136"/><stop offset=".65" stop-color="#211954"/><stop offset="1" stop-color="#5048b1"/>
      </linearGradient>
      <linearGradient id="paw" x2=".42" y2=".98">
        <stop stop-color="#c2ceff"/><stop offset=".65" stop-color="#9990fc"/><stop offset="1" stop-color="#6750ca"/>
      </linearGradient>
      <g id="crescent-horn" stroke-linejoin="round">
        <path d="M72 80C41 83 13 64 24 21Q27 9 34 18Q51 43 79 42L94 63Z" fill="url(#horn)" stroke="#332465" stroke-width="7"/>
        <path d="M32 46Q37 59 50 64M32 31L35 36" fill="none" stroke="#fff6bb" stroke-width="6" stroke-linecap="round"/>
        <path d="M46 68Q48 48 63 42" fill="none" stroke="#f4ad53" stroke-width="5"/>
      </g>
      <path id="body-shape" d="M34 173Q7 168 15 140Q4 126 26 110Q22 90 44 80Q61 48 101 44Q111 29 137 23Q145 22 137 35Q161 26 177 37Q182 42 171 47Q201 55 214 83Q236 89 231 111Q251 124 241 141Q249 168 222 174Q221 195 202 199Q180 232 128 229Q76 232 54 199Q34 195 34 173Z"/>
      <path id="star-shape" d="M126 163Q129 158 133 164L144 179L164 183Q171 184 166 191L152 206L154 223Q154 233 145 229L128 221L110 229Q100 233 102 223L104 205L90 191Q85 183 94 182L113 179Z"/>
    </defs>
    <g class="monster">
      <g class="feet" stroke="#332465" stroke-width="7" fill="url(#paw)">
        <ellipse cx="82" cy="216" rx="28" ry="23" transform="rotate(-15 82 216)"/>
        <ellipse cx="174" cy="216" rx="28" ry="23" transform="rotate(15 174 216)"/>
      </g>
      <g class="fluff">
        <use href="#crescent-horn"/><use href="#crescent-horn" transform="translate(256) scale(-1 1)"/>
        <use href="#body-shape" fill="url(#fur)" stroke="#302360" stroke-width="8" stroke-linejoin="round"/>
        <path d="M36 110Q40 92 53 90Q70 58 103 55M47 80Q54 69 62 68" fill="none" stroke="#d1eaff" stroke-width="6" stroke-linecap="round"/>
        <path d="M185 61Q198 68 207 86" stroke="#e3ceff" stroke-width="6" fill="none" stroke-linecap="round"/>
        <path d="M31 158Q37 159 41 154Q46 178 66 178Q78 198 128 201Q178 198 190 178Q210 178 215 154Q219 159 225 158Q218 178 204 178Q201 193 190 191Q168 217 128 215Q88 217 66 191Q55 193 52 178Q38 178 31 158" fill="#453da7" opacity=".53"/>
        <g fill="#fe9bbd">
          <ellipse cx="43" cy="151" rx="15" ry="8" transform="rotate(14 43 151)"/>
          <ellipse cx="213" cy="151" rx="15" ry="8" transform="rotate(-14 213 151)"/>
        </g>
        <path d="M128 48Q132 69 151 73Q132 75 128 94Q124 75 105 73Q124 69 128 48" fill="#fff3b8" stroke="#ffdf86" stroke-width="3" stroke-linejoin="round"/>
        <g class="face">
          ${eye(77,1)}${eye(179,-1)}
          <g class="smile">
            <path d="M111 139Q128 146 145 139C143 164 113 164 111 139" fill="#352552" stroke="#352552" stroke-linejoin="round" stroke-width="5"/>
            <path d="M117 151Q128 146 139 151Q128 164 117 151" fill="#ff94aa"/>
            <path d="M113 141L121 142L117 149ZM143 141L135 142L139 149Z" fill="#fffbe5"/>
          </g>
          <ellipse class="round-mouth" opacity="0" cx="128" cy="147" rx="10" ry="11" fill="#352552"/>
          <path class="sleep-mouth" opacity="0" d="M120 145Q128 151 136 145" stroke="#352552" fill="none" stroke-width="5" stroke-linecap="round"/>
        </g>
      </g>
      <g class="hug">
        <use href="#star-shape" fill="url(#horn)" stroke="#593983" stroke-width="6" stroke-linejoin="round"/>
        <path d="M128 174L119 186L103 189" fill="none" stroke="#fffbc2" stroke-width="5" stroke-linecap="round"/>
        <g fill="url(#paw)" stroke="#3d3086" stroke-width="6">
          <ellipse cx="85" cy="192" rx="24" ry="18" transform="rotate(31 85 192)"/>
          <ellipse cx="171" cy="192" rx="24" ry="18" transform="rotate(-31 171 192)"/>
        </g>
        <path d="M71 184Q77 177 88 184M185 184Q179 177 168 184" fill="none" stroke="#d5ceff" stroke-width="5" stroke-linecap="round"/>
      </g>
    </g>
  </svg>`;
}

function initXinggu() {
  const panel = document.getElementById('companion');
  const pet = document.getElementById('patBuddy');
  const feed = document.getElementById('feedBuddy');
  const rest = document.getElementById('restBuddy');
  const line = document.getElementById('buddyLine');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let sleeping = storage.get('sm_xinggu_sleep', false) === true;
  let timer, frame, pats = 0, snacks = 0;
  pet.innerHTML = starMonsterSVG();
  const face = pet.querySelector('.face');

  function idle() {
    panel.dataset.mood = sleeping ? 'sleep' : 'idle';
    line.textContent = sleeping ? '嘘，星咕睡着了…' : '点点我的小犄角！';
  }
  function react(mood, message) {
    if (sleeping) return;
    clearTimeout(timer);
    panel.dataset.mood = 'idle';
    // Restart the gesture even on two consecutive pats.
    void pet.offsetWidth;
    panel.dataset.mood = mood;
    line.textContent = message;
    timer = setTimeout(idle, 3200);
  }
  function setRest(value, save) {
    clearTimeout(timer);
    sleeping = value;
    if (save) {
      try { storage.set('sm_xinggu_sleep', value); } catch { /* Still rest for this session. */ }
    }
    rest.setAttribute('aria-pressed', String(value));
    rest.textContent = value ? '叫醒它' : '睡一会';
    pet.setAttribute('aria-label', value ? '叫醒星咕' : '摸摸星咕的头');
    pet.title = value ? '叫醒星咕' : '摸摸头';
    feed.disabled = value;
    idle();
    if (!value && save) react('cheer', '睡饱啦，准备好啦！');
  }
  setRest(sleeping, false);
  rest.addEventListener('click', () => setRest(!sleeping, true));
  pet.addEventListener('click', () => {
    if (sleeping) return setRest(false, true);
    const sayings = ['咕噜咕噜～', '犄角亮起来了！', '摸到一颗小星星 ✦'];
    react('pat', sayings[pats++ % sayings.length]);
  });
  feed.addEventListener('click', () => {
    const tastes = ['咔嚓，柠檬味的星星！', '这颗有点像棉花糖。', '咕噜，满肚子星光！'];
    react('snack', tastes[snacks++ % tastes.length]);
  });
  document.addEventListener('quiz-graded', event => {
    if (event.detail.correct) react('cheer', event.detail.exam ? '答对啦，继续冲！' : '答对啦，送你一颗星！');
    else react('think', '看一眼释义，再试试。');
  });
  function center() {
    cancelAnimationFrame(frame);
    face.style.removeProperty('--look-x');
    face.style.removeProperty('--look-y');
  }
  panel.addEventListener('pointermove', event => {
    if (sleeping || reduced.matches || event.pointerType !== 'mouse') return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const rect = pet.getBoundingClientRect();
      const dx = event.clientX - rect.x - rect.width / 2;
      const dy = event.clientY - rect.y - rect.height / 2;
      const distance = Math.max(38, Math.hypot(dx, dy));
      face.style.setProperty('--look-x', dx / distance * 4 + 'px');
      face.style.setProperty('--look-y', dy / distance * 4 + 'px');
    });
  });
  panel.addEventListener('pointerleave', center);
  reduced.addEventListener('change', center);
}

if (typeof module !== 'undefined') module.exports = starMonsterSVG;
else initXinggu();
