// Store one private seed per profile. Drawing and renaming never consume the
// same random stream, so a name change cannot alter the companion's appearance.
const BuddyCore = (() => {
  const key='sm_companion_v1';
  const validDay=d=>typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  function valid(data) {
    return data && typeof data==='object' && Object.keys(data).length===4 &&
      typeof data.seed==='string' && /^[0-9a-f]{32}$/.test(data.seed) &&
      Array.isArray(data.days) && data.days.length<=3 && data.days.every(validDay) &&
      new Set(data.days).size===data.days.length && typeof data.hatched==='boolean' &&
      Number.isInteger(data.rolls) && data.rolls>=0 && data.rolls<=3 &&
      (data.hatched || (!data.rolls && data.days.length<3));
  }
  function fresh() {
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    return {seed:Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''),days:[],hatched:false,rolls:0};
  }
  function advance(state,today,activity,learned) {
    if (state.hatched) return state;
    const days=new Set(state.days);
    if (validDay(today)) days.add(today);
    for (const [d,n] of Object.entries(activity)) {
      if (days.size>=3) break;
      if (n>0 && validDay(d) && d<=today) days.add(d);
    }
    const hatched=days.size>=3 || learned>=150;
    return !hatched && days.size===state.days.length?state:{...state,days:[...days],hatched};
  }
  function reroll(state) {
    return state.hatched && state.rolls<3?{...state,rolls:state.rolls+1}:state;
  }
  function stream(seed) {
    let state=0;
    for (const c of seed) state=(Math.imul(state,31)+c.charCodeAt(0))|0;
    return ()=>{
      let x=state=(state+0x6d2b79f5)|0;
      x=Math.imul(x^(x>>>15),x|1);
      x^=x+Math.imul(x^(x>>>7),x|61);
      return ((x^(x>>>14))>>>0)/4294967296;
    };
  }
  const eyes=['#24202c','#904f2c','#e63c44','#328aee','#2da779','#f06ca9','#9760df','#f1bb27'];
  const pick=(list,r)=>list[Math.floor(r()*list.length)];
  function traits(seed) {
    const random=stream(seed+'-body');
    const male=random()<.5;
    const options=['spots','wings','horns','glasses','fangs','ghost'];
    if (male) options.push('odd');
    const draw=()=>options.splice(Math.floor(random()*options.length),1)[0];
    const features=[draw(),draw()];
    const has=k=>features.includes(k);
    const iris=pick(eyes,random);
    const ghost=has('ghost');
    const hue=ghost?pick([150,200,333],random)+Math.floor(random()*25)-12:Math.floor(random()*360);
    const sat=48+Math.floor(random()*34), light=63+Math.floor(random()*19);
    return {
      male,features,ghost,iris,other:has('odd')?pick(eyes.filter(x=>x!==iris),random):iris,
      skin:'hsl('+hue+','+sat+'%,'+light+'%)',shadow:'hsl('+((hue+343)%360)+','+sat+'%,'+(light-19)+'%)',
      spots:has('spots')?4+Math.floor(random()*14):0, wings:has('wings')?.72+random()*.52:0,
      horns:has('horns')?pick([1,2],random):0,glasses:has('glasses')?pick(['square','mono','uneven'],random):null,
      fangs:has('fangs')?pick([1,2],random):0,side:random()<.5?-1:1,
      tilt:Math.floor(random()*13)-6,scarf:pick(['#ed6153','#49b6a3','#e89a25','#8073d6','#c44b80'],random)
    };
  }
  function name(seed,rolls=0) {
    const r=stream(seed+'-names'),choose=list=>pick(list,r);
    const names=new Set();
    while (names.size<=rolls) {
      const n=r();
      const a=choose(['卷','米','豆','团','桃','橘','栗','星','雾','云','绒','糖','芽','泡','露','啵','咕','橙','莓','柚']);
      const b=choose(['宝','糕','叽','铃','酥','仔','蓬','吉','丸','果','芽','啾','梨','喵','饼','丁','瓜','团']);
      names.add(n<.25?a+b:n<.95?choose(['小','阿','软','圆','糯','毛','布','咕','呆','胖','甜','皮'])+a+b:
        choose(['月光','奶油','焦糖','抹茶','薄荷','海盐','椰奶','蓝莓'])+a+b);
    }
    return [...names][rolls];
  }
  return {key,valid,fresh,advance,reroll,traits,name,stream};
})();
if (typeof module!=='undefined') module.exports=BuddyCore;
