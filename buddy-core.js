// Store one private seed per profile. Drawing and renaming never consume the
// same random stream, so a name change cannot alter the companion's appearance.
const BuddyCore = (() => {
  const key='sm_companion_v1';
  const validDay=d=>typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const thresholds=[50,100,200,500,1000,2000,10000,20000,50000];
  function progress(words,extra={}) {
    let pk=0,daily=0;
    for (const bonus of Object.values(extra.bonus||{})) {pk+=bonus.pk;daily+=bonus.daily;}
    const xp=words+pk+daily,level=thresholds.filter(n=>xp>=n).length;
    const floor=thresholds[level-1]||0,next=thresholds[level];
    return {words,pk,daily,xp,level,next,percent:next?100*(xp-floor)/(next-floor):100};
  }
  const namesLeft=(state,level)=>state.hatched?Math.max(0,Math.min(3,level)-state.rolls):0;
  function valid(data) {
    return data && typeof data==='object' && Object.keys(data).every(k=>['seed','days','hatched','rolls','nameSeed','form','look'].includes(k)) &&
      (!Object.hasOwn(data,'form') || (data.hatched && ['horse','snake','fish'].includes(data.form))) &&
      (!Object.hasOwn(data,'look') || (data.hatched && ['peach','cloud','honey'].includes(data.look))) &&
      (!Object.hasOwn(data,'nameSeed') || (data.hatched && typeof data.nameSeed==='string' && /^[0-9a-f]{32}$/.test(data.nameSeed))) &&
      typeof data.seed==='string' && /^[0-9a-f]{32}$/.test(data.seed) &&
      Array.isArray(data.days) && data.days.length<=3 && data.days.every(validDay) &&
      new Set(data.days).size===data.days.length && typeof data.hatched==='boolean' &&
      Number.isInteger(data.rolls) && data.rolls>=0 && data.rolls<=3 &&
      (data.hatched || (!data.rolls && data.days.length<3));
  }
  // Keep draft-era backups readable, then save only the original companion fields.
  function normalize(data) {
    if (!valid(data)) return null;
    if (!Object.hasOwn(data,'form') && !Object.hasOwn(data,'look')) return data;
    const {form,look,...original}=data;
    return original;
  }
  function fresh() {
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    return {seed:Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''),days:[],hatched:false,rolls:0};
  }
  // Legacy hatched companions stay with their owner, including their name and rolls.
  function advance(state,level) {
    return state.hatched || level<1 ? state : {...state,hatched:true};
  }
  function reroll(state,level) {
    return namesLeft(state,level)>0 ? {...state,rolls:state.rolls+1} : state;
  }
  function rerollPet(state,level) {
    if(!state.hatched || level<3 || state.nameSeed) return state;
    return {...state,nameSeed:state.seed,seed:fresh().seed};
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
  return {key,valid,normalize,fresh,thresholds,progress,namesLeft,advance,reroll,rerollPet,traits,name,stream};
})();
if (typeof module!=='undefined') module.exports=BuddyCore;
