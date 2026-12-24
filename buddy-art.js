// An inked character drawn in two articulated sections. All SVG values come
// from the fixed palettes and bounded geometry in BuddyCore.
const BuddyArt=(()=>{
  const core=typeof module!=='undefined'?require('./buddy-core'):BuddyCore;
  const ink='#201d32', ivory='#fff6d9';
  const wrap=body=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="512" height="512" aria-hidden="true" stroke="${ink}" stroke-width="6.8" stroke-linejoin="round" stroke-linecap="round" fill="none">${body}</svg>`;
  function egg(t,stage) {
    const seam=['M73 121 90 127 106 119 125 128 143 118 160 125 181 118',
      'M68 116 86 126 103 114 123 127 143 111 158 124 185 112 197 122',
      'M60 114 80 127 98 110 112 121 128 103 148 121 172 104 185 119 197 111'][stage];
    return wrap(`<g class="monster"><g class="fluff">
      <path d="M128 23C171 20 206 90 205 145C204 191 175 216 126 216C81 216 49 187 51 141C52 94 87 25 128 23Z" fill="${ivory}" stroke-width="9"/>
      <path d="M169 53C215 111 205 209 123 207Q83 205 66 175Q168 200 169 53" stroke="none" fill="${t.skin}"/>
      <g stroke="none" fill="${t.shadow}">
        <ellipse cx="111" cy="58" rx="13" ry="17" transform="rotate(29 111 58)"/>
        <circle cx="140" cy="48" r="6"/><circle cx="81" cy="98" r="8"/>
        <ellipse cx="172" cy="93" rx="11" ry="16" transform="rotate(-22 172 93)"/>
        <circle cx="94" cy="167" r="12"/><circle cx="115" cy="171" r="5"/>
        <circle cx="163" cy="161" r="9"/>
      </g>
      <path d="M92 78Q104 48 124 43" stroke="white" stroke-width="7"/>
      <path d="${seam}L166 143 146 137 128 149 108 138 90 144Z" fill="${ink}" stroke-width="5"/>
      <g class="face"><g class="open-eye">
        <g class="pupil" fill="#ffd768" stroke="none"><ellipse cx="111" cy="129" rx="5" ry="7"/><ellipse cx="143" cy="128" rx="5" ry="7"/></g>
      </g><path class="happy-eye" d="M104 132 111 126 117 132M137 132 143 126 149 132" stroke="#ffdc84" stroke-width="3.5" opacity="0"/>
      <path class="sleep-eye" d="M105 130h12m20 0h12" stroke="#ffdc84" stroke-width="3.5" opacity="0"/></g>
      ${stage?'<path d="M105 117 115 100 107 95 124 82M144 140 138 158 147 163 141 182" stroke-width="4"/>':''}
      ${stage===2?'<path d="M126 104 142 81 134 68 144 60M80 128 68 145 83 153 76 169" stroke-width="4"/>':''}
    </g><g class="hug">
      <path d="M47 187Q75 193 98 203Q125 209 150 199Q178 183 210 188L199 208L214 216Q186 239 132 237Q74 239 42 218L56 206Z" fill="${t.scarf}"/>
      <path d="M60 206Q97 238 192 211" stroke="#fff2c4" stroke-width="5" stroke-dasharray="8 10"/>
      <path d="M125 192 133 206 147 211 133 218 126 234 119 220 103 213 117 205Z" fill="#ffce51" stroke-width="4"/>
    </g></g>`);
  }
  function eye(x,y,r,color) {
    return `<g transform="translate(${x} ${y}) scale(${r/24})">
      <g class="open-eye"><ellipse rx="24" ry="26" fill="#fffdf3" stroke-width="5"/>
        <g class="pupil" stroke="none"><circle r="17.7" fill="${color}"/>
          <ellipse rx="8.2" ry="13.6" fill="#12111d"/><circle cx="-6" cy="-8" r="5" fill="#fff"/>
          <circle cx="7" cy="7" r="2.5" fill="#fff"/></g></g>
      <path class="happy-eye" d="M-16 2Q-2-22 16 1" opacity="0"/>
      <path class="sleep-eye" d="M-16 1Q0 10 16 1" opacity="0"/>
    </g>`;
  }
  function lenses(t) {
    if (!t.glasses) return '';
    const lens=(x,y,r,square,chain)=>`<g transform="translate(${x} ${y})">
      ${square?`<rect x="-${r}" y="-${r-1}" width="${2*r}" height="${2*r-2}" rx="9"/>`:`<circle r="${r}"/>`}
      <path d="M${-r*.55} ${-r*.59}l9 -6M${-r*.6} ${-r*.39}l12 -8" stroke="white" stroke-width="3"/>
      ${chain?`<path d="M${r*.86} ${r*.49}q19 42 32 3" stroke="#503528" stroke-width="4" fill="none" stroke-dasharray="2 5"/>`:''}
    </g>`;
    const square=t.glasses==='square';
    const design=t.male?t.glasses==='mono'?lens(161,76,28,false,true):
      lens(94,79,30,true,false)+lens(161,76,28,square,false)+'<path d="M124 78Q128 73 133 78"/>':
      t.glasses==='uneven'?'<path d="M90 69Q90 33 128 33H157Q165 33 165 42V98Q165 105 158 105H128Q90 105 90 69Z"/><path d="M103 52l12-10" stroke="white" stroke-width="4"/>':lens(128,69,36,square,!square);
    return `<g stroke="#302644" fill="#89e9ff" fill-opacity=".09" stroke-width="6">${design}</g>`;
  }
  function wing(t,flip) {
    return `<g transform="translate(${128+flip*34} 166) scale(${flip*t.wings} ${t.wings})"><g class="wing">
      <path d="M0 6Q18-30 67-54L58-30Q80-17 50-12Q67 6 41 10Q48 34 17 22L0 19Z" fill="${t.skin}" stroke-width="5.8"/>
      <path d="M10 6Q27-8 50-26M11 12 40 3" stroke-width="4"/>
      <path d="M48-29 53-36" stroke="${ivory}" stroke-width="5"/>
    </g></g>`;
  }
  function horn(x,flip) {
    return `<g transform="translate(${x} 44) scale(${flip} 1)">
      <path d="M-18-4Q-7-18 6-39Q20-27 17 6Z" fill="${ivory}" stroke-width="6"/>
      <path d="M0-23 12-17M-7-14 8-8" stroke-width="3.3"/>
    </g>`;
  }
  function monster(t,seed) {
    const r=core.stream(seed+'-flecks');
    const spots=Array.from({length:t.spots},(_,i)=>{
      const x=i%2?184-r()*12:69+r()*14;
      const y=64+r()*47;
      const center=i%3===0;
      return `<circle cx="${center?100+r()*53:x}" cy="${center?39+r()*10:y}" r="${3+5*r()}" />`;
    }).join('');
    const body=t.ghost?`<g>
      <path d="M95 133Q104 184 75 218Q94 214 103 203Q103 230 81 244Q125 246 147 220L144 236Q189 218 172 177L186 188Q164 160 161 133Z" fill="${t.skin}"/>
      <path d="M131 174Q144 195 115 228Q144 216 157 187L153 205Q163 172 131 174" fill="#fff8e0" stroke="none"/>
      <path d="M178 212Q173 227 186 230Q204 227 191 201L187 215Z" fill="${t.skin}" stroke-width="4"/>
    </g>`:`<g>
      <path d="M104 128Q71 173 90 203L86 217Q64 225 77 237Q87 244 116 238L124 208 135 209 143 238Q171 245 182 234Q191 223 169 217L166 204Q188 157 151 127Z" fill="${t.skin}" stroke-width="8"/>
      <path d="M95 211Q114 220 119 202L137 204 142 220 161 213 161 190 94 188Z" fill="${t.shadow}" stroke="none"/>
      <ellipse cx="128" cy="175" rx="28" ry="31" fill="${ivory}" stroke-width="4"/>
      <path d="M124 180l8 8m0-9-8 9M90 235l1-6M100 236l1-5M162 230l1 6M171 229l1 5" stroke-width="3.5"/>
    </g>`;
    const fangs=t.fangs?`<g transform="translate(128 114) scale(${t.side} 1)" fill="white" stroke-width="3.6">
      <path d="M-25 -1 -18 15 -11 1Z"/>${t.fangs===2?'<path d="M12 1 19 14 25-2Z"/>':''}</g>`:'';
    const eyes=t.male?eye(94,77,23,t.iris)+eye(161,75,22,t.other):eye(128,69,28,t.iris);
    return wrap(`<g class="monster">
      ${t.wings?wing(t,1)+wing(t,-1):''}
      <g opacity="${t.ghost?.76:1}">
        ${body}
        <g class="hug" fill="${t.skin}">
          <path d="M94 149Q82 147 66 174Q53 185 59 197Q70 208 80 196L99 168"/>
          <path d="M163 149Q175 145 186 165Q199 180 195 192Q187 205 176 196L157 165"/>
          <path d="M63 199 67 193M71 201 75 195M186 195 184 189M178 194 177 189" stroke-width="3.5"/>
        </g>
        <g class="fluff"><g transform="rotate(${t.tilt*.57} 128 88)">
          ${t.horns===1?horn(128,t.side):t.horns===2?horn(81,-1)+horn(173,1):''}
          <path d="M58 92C43 41 87 23 117 26Q157 16 184 42Q210 62 199 93Q210 122 168 132C131 146 74 135 60 114Q51 106 58 92Z" fill="${t.skin}" stroke-width="8"/>
          <path d="M59 95Q85 128 137 125Q180 125 197 94Q207 125 146 133Q70 135 59 95" fill="${t.shadow}" stroke="none"/>
          <g fill="${t.shadow}" stroke="none">${spots}</g>
          <path d="M73 53Q80 42 94 40M100 37 105 36" stroke="#fff" opacity=".68" stroke-width="5.2"/>
          <path d="M70 100l-4 6M76 103l-4 6M178 103l-4 6M184 100l-4 6" stroke="#a43852" stroke-width="3.4"/>
        </g></g>
      </g>
      <path d="M85 136Q64 132 44 152L59 154 52 172Q79 167 96 146" fill="${t.scarf}" stroke-width="5"/>
      <path d="M89 131Q132 145 165 129Q176 132 170 144Q130 160 85 145Q78 136 89 131" fill="${t.scarf}" stroke-width="5"/>
      <path d="M108 137 112 145 121 147 113 153 110 162 104 154 96 151 104 146Z" fill="#ffce55" stroke-width="3.5"/>
      <g class="face" transform="rotate(${t.tilt*.57} 128 88)">
        ${eyes}
        <path class="smile" d="M100 111Q108 119 119 113Q132 121 141 113Q151 116 156 109" stroke-width="5"/>
        <ellipse class="round-mouth" cx="128" cy="116" rx="11" ry="8" fill="#882947" stroke-width="4" opacity="0"/>
        <path class="sleep-mouth" d="M119 115q9 3 16-1" stroke-width="4.5" opacity="0"/>
        ${fangs}${lenses(t)}
      </g>
    </g>`);
  }
  function draw(state,stage=0) {
    const t=core.traits(state.seed);
    return state.hatched?monster(t,state.seed):egg(t,stage);
  }
  const url=svg=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  return {draw,url};
})();
if (typeof module!=='undefined') module.exports=BuddyArt;
