// Generated from lostark-score 6bf048287b6cdfba0ea4ab1b77ce7cf47e2100f9 by scripts/sync-score.mjs
import { evaluateBuild, gridParts, type Build, type HiddenState } from './build';
import { BUILD_RULES } from './buildRules';
import { displayStates, explain, GEM_SETS, gemOf, knownBase, MAIN_PER_CARD_STAT, PET_STATS, petEffect, prepare, resolveRoster, rewardStats, staleStats, youngCards, type ProfileEvidence, type RosterResult } from './roster';

/** What was different when the official CP was recorded. */
export type RecordChange = 'pet' | 'gems' | 'roster' | 'stats' | 'cards' | 'grid' | 'orb' | 'avatar' | 'books' | 'gear';
export interface RecordedMoment {
  build: Build;
  state: HiddenState;
  power: number;
  changed: RecordChange[];
  /**
   * The figure is within the range of what can have changed, but no value of its own confirms it. Set for an
   * earlier orb: its power is listed nowhere, so build.fixed holds what the official CP leaves for it.
   */
  fitted?: true;
  /**
   * The whole roster shows AP of before the same change of gems, which reads as other companions than it has.
   * state then holds the bonuses of today too, and what resolveRoster made of the roster does not.
   */
  shared?: true | undefined;
}
/** A sibling, with what resolveRoster made of it. */
export interface Mate {
  build:Build; offsets?:readonly number[]; result?:RosterResult;
  /** What resolveRoster makes of this character without its siblings, whose records can be of another day. */
  alone?:RosterResult;
  /** AP evidence. With it, gems that only AP and official CP together can name are looked for as well. */
  profile?:ProfileEvidence;
  /** What this function found for a sibling. Its earlier gems are gems of the roster. */
  moment?:RecordedMoment;
  /** Official CP of a sibling. One that already fits settles the card effect of the roster. */
  power?:number;
  /** Basic attack in build.flat that comes from the orb, which only one kind of orb gives. */
  orbFlat?:number;
  /** What the build loses when one piece of gear goes back a few refines. Gear is listed live as well. */
  refines?:readonly {main:number; weapon:number; amplification:number; steps:number}[];
}

/** Official CP has two decimals. Anything less than half of the last one is the same figure. */
const SAME=.005;
/** Three points of main stat move CP by less than this, even for the strongest characters. */
const REACH=.15;
/** AP is shown without its fraction, which leaves the main stat of a roster open by a few points. */
const MAIN_STEPS=[0,-1,1,-2,2,-3,3];

/**
 * The state that gives the official CP to the last digit, or null. Only the main stat may move, by up to three
 * points. A state that already fits is returned as it is.
 */
export function exactState(build:Build, state:HiddenState, official:number): HiddenState | null {
  for (const by of MAIN_STEPS) {
    const then=by ? {...state,main:state.main+by} : state, off=Math.abs(evaluateBuild(build,then).power-official);
    if (off<SAME) return then;
    if (off>REACH) return null;
  }
  return null;
}

/**
 * The state of a character that no sibling can speak for: the likeliest one that gives both attack displays and the
 * official CP to the last digit. A CP that has nothing to do with the profile fits one time in a thousand.
 */
export function stateFromPower(build:Build, profile:ProfileEvidence, official:number): HiddenState | null {
  for (const {state,from,to} of displayStates(profile)) {
    const at=exactState(build,state,official);
    if (at && at.main>=from-1 && at.main<=to+1) return at;
  }
  return null;
}
/** What the collections of a roster give at a time, nothing first. */
const REWARDS=[0,10,25];
/** Main stat that the levels since the last visit of this character have given its roster. */
function levelLag(own:Mate, mates:readonly Mate[]): number {
  const level=own.profile?.rosterLevel;
  if (level==null) return 0;
  const top=Math.max(level,...mates.flatMap(m=>m.profile?.rosterLevel ?? []));
  return rewardStats(top,{}).main-rewardStats(level,{}).main;
}
const COMPANIONS=[...BUILD_RULES.roster.companion.keys()];
/** One or two companions a step further or back. */
const STEPS=[6,10,20,-6,-10,-20];
/** What an orb without paradise power adds to CP, and the most that paradise power has added to one of the last weeks. */
const NEW_ORB=10.8, ORB_GAIN=2.2;
/** The same for the basic attack of the other kind of orb. */
const NEW_ORB_FLAT=4250, ORB_FLAT_GAIN=200;
/** The most that an orb of an earlier season adds: the highest paradise power of season 4. */
const ORB_MAX=190.4;
/** What an ability stone or its bonus can add to one engraving. */
const STONES=[0,1,2,3,4,5,7];
/** Combat stats with every potion drunk, before and after the last ones were added. */
const FULL_STATS=[3667,3683];
/** Main stat percentages that avatars can add up to: half, one or two for each of four parts. */
const AVATARS=Array.from({length:17},(_,i)=>i/2);
/** The least likely AP reading that may back an earlier set of gems. */
const READABLE=-4;

type Gems=Build['gems'];
const listed=(gems:Gems)=>gems.map(g=>g.level).sort((a,b)=>a-b).join();

/** Lists of as many gems with the same basic attack, no gem further than two levels from the others' middle. */
function sameTotal(gems:Gems): Gems[] {
  const goal=Math.round(100*gems.reduce((n,g)=>n+g.basePct,0)), found:Gems[]=[];
  const middle=gems.map(g=>g.level).sort((a,b)=>a-b)[gems.length>>1]!;
  const levels=[-2,-1,0,1,2].map(d=>middle+d).filter(level=>BUILD_RULES.gem[level]!=null);
  const go=(at:number,left:number,total:number,list:Gems)=>{
    if (!left) { if (total===goal && listed(list)!==listed(gems)) found.push(list); return; }
    if (at===levels.length) return;
    const gem=gemOf(levels[at]!), bp=Math.round(100*gem.basePct);
    for (let n=0;n<=left && total+n*bp<=goal;n++) go(at+1,left-n,total+n*bp,[...list,...Array<Gems[number]>(n).fill(gem)]);
  };
  go(0,gems.length,0,[]);
  return found;
}

/** Percent that a level of each dealer option of the grid gems gives, as the game rounds it down. */
const OPTIONS={
  attack:(level:number)=>Math.floor(level*13/2.4+1e-9)/100,
  additional:(level:number)=>Math.floor(level*97/12+1e-9)/100,
  boss:(level:number)=>Math.floor(level*13/1.2+1e-9)/100,
};
const optionLevel=(kind:keyof typeof OPTIONS,pct:number)=>
  Array.from({length:131},(_,level)=>level).find(level=>Math.abs(OPTIONS[kind](level)-pct)<.0051);

/**
 * The displayed attack power is the basic one times the attack level of the grid gems. When that is
 * not the listed level, AP was taken with another gem in the grid. This lists every single gem that
 * could have been there: one core with other points, and another level of one more option.
 */
function otherGrids(e:ProfileEvidence): {build:Build;steps:number}[] {
  const {build}=e, out:{build:Build;steps:number}[]=[];
  if (build.role!=='dealer') return out;
  const levels={attack:optionLevel('attack',build.attackPct),additional:optionLevel('additional',build.additionalPct),boss:optionLevel('boss',build.bossPct)};
  if (levels.attack==null || levels.additional==null || levels.boss==null) return out;
  const display=(b:Build)=>{ const g=gridParts(b); return (e.basic+.5+g.flat)*(1+(g.attackBp+Math.round(b.attackPct*100))/1e4)-e.final-.5; };
  if (Math.abs(display(build))<=3) return out;
  const grids=[{cores:build.cores,moved:0}];
  for (const [i,core] of build.cores.entries()) for (const d of [-3,-2,-1,1,2,3]) if (core.points+d>=10 && core.points+d<=20)
    grids.push({cores:build.cores.map((c,k)=>k===i ? {...c,points:c.points+d} : c),moved:Math.abs(d)});
  for (const {cores,moved} of grids) for (let attack=Math.max(0,levels.attack-5);attack<=levels.attack+5;attack++) {
    const then={...build,cores,attackPct:OPTIONS.attack(attack)};
    if (Math.abs(display(then))>3) continue;
    for (const kind of ['additional','boss'] as const) for (let d=-5;d<=5;d++) if (levels[kind]!+d>=0)
      out.push({build:{...then,[kind+'Pct']:OPTIONS[kind](levels[kind]!+d)},steps:moved+Math.abs(d)/5});
  }
  return out;
}

/** Every list of one level, or of two levels next to each other, that adds this much basic attack. */
function adjacent(bp:number): Gems[] {
  const out:Gems[]=[];
  for (const level of Object.keys(BUILD_RULES.gem).map(Number)) for (let n=1;n<=11;n++) for (let up=0;n+up<=11;up++) {
    if (up && BUILD_RULES.gem[level+1]==null) break;
    const list=[...Array<Gems[number]>(n).fill(gemOf(level)),...Array<Gems[number]>(up).fill(gemOf(level+1))];
    if (Math.round(100*list.reduce((sum,g)=>sum+g.basePct,0))===bp) out.push(list);
  }
  return out;
}

/** The list itself and what is left of it without one or two gems. */
function parts(gems:Gems): {gems:Gems;steps:number}[] {
  const out=[{gems,steps:1}];
  for (const [i] of gems.entries()) {
    const once=gems.filter((_,k)=>k!==i);
    out.push({gems:once,steps:1.5});
    for (const [j] of once.entries()) if (j>=i) out.push({gems:once.filter((_,k)=>k!==j),steps:2});
  }
  return out;
}

/** Gem lists one upgrade session away: up to four levels lower or higher, or one gem swapped, taken out or put in. */
function nearby(gems:Gems): {gems:Gems;steps:number}[] {
  const found=new Map<string,{gems:Gems;steps:number}>();
  const offer=(list:Gems,steps:number)=>{
    const key=listed(list), was=found.get(key);
    if (list.length<=11 && (!was || was.steps>steps)) found.set(key,{gems:list,steps});
  };
  const swap=(list:Gems,level:number,to:number)=>{
    const at=list.findIndex(g=>g.level===level);
    return list.map((g,i)=>i===at ? gemOf(to) : g);
  };
  const levels=(list:Gems)=>[...new Set(list.map(g=>g.level))];
  for (const by of [-1,1]) {
    let front=[gems];
    for (let step=1;step<=4;step++) {
      const next=new Map<string,Gems>();
      for (const list of front) for (const level of levels(list)) if (BUILD_RULES.gem[level+by]!=null) {
        const moved=swap(list,level,level+by);
        next.set(listed(moved),moved);
      }
      front=[...next.values()];
      for (const list of front) offer(list,step/2);
    }
  }
  const any=Object.keys(BUILD_RULES.gem).map(Number);
  for (const level of levels(gems)) {
    offer(gems.filter((_,i)=>i!==gems.findIndex(g=>g.level===level)),2);
    for (const to of any) if (to!==level) offer(swap(gems,level,to),2);
  }
  if (gems.length) for (const level of any) offer([...gems,gemOf(level)],2);
  found.delete(listed(gems));
  return [...found.values()];
}

type Books=Build['books'];
/** What an engraving counts for, so that names with the same effect are tried once. */
function bookKind(name:string, role:Build['role']): string | null {
  const known=role==='dealer' ? BUILD_RULES.engravings.dealer : BUILD_RULES.engravings.supporter;
  if (known.none.has(name)) return 'none';
  if (known.full.has(name)) return 'full';
  if (role==='dealer' && BUILD_RULES.halfForDealer.has(name)) return 'half';
  return BUILD_RULES.sixth[role].has(name) ? 'sixth' : null;
}

/**
 * Engravings worn before one or two were swapped, or before there were any. Books are read for the
 * whole roster (24,165 of 24,312 names have one level in it), and a slot keeps its enhancement.
 */
function otherBooks(build:Build, mates:readonly Mate[]): {books:Books;steps:number}[] {
  const read=new Map<string,number>(), out:{books:Books;steps:number}[]=[{books:[],steps:0}];
  for (const {books} of [build,...mates.map(m=>m.build)]) for (const b of books) read.set(b.name,Math.max(b.level,read.get(b.name) ?? 0));
  const names=new Map<string,{name:string;level:number;known:boolean}>();
  for (const [name,level] of read) {
    const kind=bookKind(name,build.role);
    if (kind && !build.books.some(b=>b.name===name)) names.set(kind+(kind==='none' ? '' : level),{name,level,known:true});
  }
  const known=build.role==='dealer' ? BUILD_RULES.engravings.dealer : BUILD_RULES.engravings.supporter;
  const unread=[...known.full].find(name=>!read.has(name));
  if (unread) for (const level of [0,1,2,3,4]) if (!names.has('full'+level)) names.set('full'+level,{name:unread,level,known:false});
  const swap=(books:Books,at:number,to:{name:string;level:number})=>books.map((b,i)=>i===at ? {...to,enhance:b.enhance} : b);
  for (const [i] of build.books.entries()) for (const one of names.values()) {
    const once=swap(build.books,i,{name:one.name,level:one.level});
    out.push({books:once,steps:one.known ? .5 : .7});
    if (one.known) for (const [j] of build.books.entries()) if (j>i) for (const two of names.values())
      if (two.name!==one.name && (two.known || two.level===0)) out.push({books:swap(once,j,{name:two.name,level:two.level}),steps:1});
  }
  return out;
}

const cpOf=(gems:Gems)=>gems.reduce((n,g)=>n+BUILD_RULES.gem[g.level]!,0);
const sumBp=(gems:Gems)=>Math.round(100*gems.reduce((n,g)=>n+g.basePct,0));

/**
 * Gems are listed live. When the whole roster changed them since, by as much basic attack each, AP of before
 * looks like other companions to everyone, and all of them miss official CP by the same factor. Every list has
 * one such total to go with it, so a sibling has to give its own official CP to the cent with that total.
 */
function sharedGems(own:Mate, mates:readonly Mate[], estimate:HiddenState, official:number): RecordedMoment | null {
  type Then={gems:Gems;moved:number;steps:number};
  const same=mates.filter(m=>m.power!=null && m.build.gems.length && m.result?.estimate?.baseBp===estimate.baseBp &&
    m.result.estimate.mainPct===estimate.mainPct && !m.result.gemsHeld);
  if (!same.length || !own.build.gems.length || own.result?.gemsHeld) return null;
  const lists=(build:Build): Then[]=>{
    const now=sumBp(build.gems);
    return nearby(build.gems).map(({gems,steps})=>({gems,steps,moved:sumBp(gems)-now})).filter(x=>x.moved);
  };
  const gives=(build:Build,state:HiddenState,{gems,moved}:Then,power:number)=>{
    const then={...build,gems};
    try {
      const at=exactState(then,{...state,baseBp:state.baseBp-moved},power);
      return at && {build:then,state:at,power};
    } catch { return null; }
  };
  const theirs=same.map(m=>({m,lists:lists(m.build)}));
  for (const then of lists(own.build).sort((a,b)=>a.steps-b.steps)) {
    if (!knownBase(estimate.baseBp-then.moved+100,estimate.mainPct)) continue;
    const found=gives(own.build,estimate,then,official);
    if (found && theirs.some(({m,lists})=>lists.some(x=>x.moved===then.moved && gives(m.build,m.result!.estimate!,x,m.power!))))
      return {...found,changed:['gems','roster'],shared:true};
  }
  return null;
}

/** A list these gems can have been raised from that adds exactly this much to AP and to CP, highest gems first. */
function raisedFrom(gems:Gems, attack:number, cp:number): Gems | null {
  const levels=Object.keys(BUILD_RULES.gem).map(Number).sort((a,b)=>b-a), most=gems.map(g=>g.level).sort((a,b)=>b-a);
  const dead=new Set<string>();
  const go=(at:number,top:number,attackLeft:number,cpLeft:number): Gems | null => {
    if (!cpLeft) return attackLeft ? null : [];
    const high=Math.min(top,most[at] ?? 0), key=[at,top,attackLeft,cpLeft].join();
    // Every gem that is still to come adds at most what the highest one does.
    if (!high || cpLeft>(most.length-at)*BUILD_RULES.gem[high]! || dead.has(key)) return null;
    for (const level of levels) if (level<=high) {
      const gem=gemOf(level), rest=attackLeft-Math.round(100*gem.basePct), left=cpLeft-BUILD_RULES.gem[level]!;
      const list=rest<0 || left<0 ? null : go(at+1,level,rest,left);
      if (list) return [gem,...list];
    }
    dead.add(key);
    return null;
  };
  return go(0,Infinity,attack,cp);
}

/**
 * A record of before many gems of the roster were raised at once, too far from the live list to try one by one. AP
 * names what they added and official CP has to agree, both in a state that the official CP of a sibling confirms.
 * Other lists give the same two figures, so the one returned stands for all of them.
 */
function beforeRaise(own:Mate, mates:readonly Mate[], official:number): RecordedMoment | null {
  const {build,profile}=own;
  if (!profile || !build.gems.length) return null;
  const states:HiddenState[]=[];
  for (const {build:theirs,result,power} of mates) {
    const e=result?.estimate;
    if (!e || power==null || states.some(s=>s.baseBp===e.baseBp && s.mainPct===e.mainPct)) continue;
    try { if (exactState(theirs,e,power)) states.push(e); } catch { /* This sibling confirms nothing. */ }
  }
  const [ap]=prepare([profile],false), now=sumBp(build.gems);
  let best:RecordedMoment|null=null, top=READABLE;
  for (const e of states) for (let attack=0;attack<now;attack+=5) {
    const reading=explain(ap!,{main:e.main,total:e.baseBp+100,mainPct:e.mainPct},(attack-now)/100,2);
    if (!reading || reading.score<=top) continue;
    const one={...build,gems:[{level:1,basePct:attack/100}]}, scale=1+BUILD_RULES.gem[1]!/1e4;
    for (const by of MAIN_STEPS) {
      const {raw}=evaluateBuild(one,{...e,main:e.main+by,statBonus:reading.loss});
      const cp=Math.round(((official+SAME-build.fixed)/(raw-build.fixed)*scale-1)*1e4);
      const gems=cp>=0 ? raisedFrom(build.gems,attack,cp) : null;
      const state=gems && exactState({...build,gems},{...e,statBonus:reading.loss},official);
      if (!state) continue;
      top=reading.score;
      best={build:{...build,gems:gems!},state,power:official,changed:['gems']};
      break;
    }
  }
  return best;
}

/**
 * What the gems gave to CP when both figures were taken, in basis points. Official CP over basic attack leaves nothing
 * of the roster but the pet on display, so this needs no roster state. Null when it is not a whole number.
 */
function gemShare({build,profile,power}:Mate): number | null {
  if (!profile || !power) return null;
  const {flat,attackBp}=gridParts(build), dealer=build.role==='dealer';
  let factor:number;
  try { ({factor}=evaluateBuild({...build,gems:[]},{main:0,baseBp:0,mainPct:0,statBonus:0})); } catch { return null; }
  const attack=(basic:number)=>dealer ? (basic+flat)*(1+(attackBp+Math.round(build.attackPct*100))/1e4) : basic;
  const share=(cp:number,basic:number)=>((cp-build.fixed)/(attack(basic)*factor)-1)*1e4;
  const from=share(power,profile.basic+1), to=share(power+2*SAME,profile.basic), whole=Math.ceil(from-1e-6);
  return to-from<.3 && whole>=0 && whole<=to+1e-6 ? whole : null;
}

/**
 * Every member lists fewer gems than its figures were taken with, so AP cannot tell gems from companions. Members that
 * need the same whole share wore the same set. With that set listed the roster has to give the official CP.
 */
function setBefore(own:Mate, mates:readonly Mate[], official:number): RecordedMoment | null {
  const share=gemShare({...own,power:official});
  if (share==null || !own.profile || share===cpOf(own.build.gems)) return null;
  const same=mates.filter(m=>cpOf(m.build.gems)!==share && gemShare(m)===share);
  const set=same.length ? GEM_SETS.find(({gems})=>cpOf(gems)===share) : undefined;
  if (!set) return null;
  const members=[own,...mates].filter(m=>m.profile).map(m=>
    m===own || same.includes(m) ? {...m.profile!,build:{...m.build,gems:set.gems}} : m.profile!);
  const estimate=resolveRoster(members,true)[0]?.estimate, build={...own.build,gems:set.gems};
  const state=estimate && exactState(build,estimate,official);
  return state ? {build,state,power:official,changed:['gems']} : null;
}

/**
 * The character page mixes data of different moments: equipment and gems are live, while the
 * official CP stays as it was at the last sync. This looks for a moment of the same roster that
 * gives the official figure to the cent: another pet or card reading, gems the roster owns or is
 * likely to have owned, the bonuses a sibling still shows, combat stats a loadout change left
 * unfinished, an earlier step of companions and pet book, another gem in the grid, other avatars or
 * engravings, no orb yet, or a smaller card effect. Only whole states are tried. Nothing is fitted, so no match is returned as null.
 */
export function recordedMoment(own:Mate, mates:readonly Mate[], official:number): RecordedMoment | null {
  const estimate=own.result?.estimate ?? own.result?.guess, {build}=own;
  const together=mates.find(m=>m.moment?.shared)?.moment;
  if (together && own.result && estimate) {
    // The bonuses that everyone seemed to have are not those of the roster. The rest starts from the right ones.
    const {baseBp,mainPct}=together.state, today={...estimate,baseBp,mainPct};
    const then=sharedGems(own,mates,estimate,official) ?? recordedMoment({...own,result:{...own.result,estimate:today},alone:undefined},
      mates.map(m=>m.moment ? {...m,moment:{...m.moment,shared:undefined}} : m),official);
    return then && {...then,shared:true};
  }
  /** `plain` options go with other gems and stats, but with no other bonus: together those fit too many figures. */
  type Option<T>={value:T; cost:number; change?:RecordChange; plain?:true};
  const states:Option<HiddenState>[]=estimate ? [{value:estimate,cost:0}] : [];
  const shown=own.offsets ? petEffect(own.offsets)?.value ?? 0 : 0;
  // AP was taken without the pet books, and the official CP with them.
  if (estimate && !shown && estimate.mainPct===0) for (const [mainPct,base] of [[1,100],[.7,70],[.4,40]])
    states.push({value:{...estimate,mainPct,baseBp:estimate.baseBp+base},cost:1,change:'pet'});
  const other=(e:HiddenState)=>!states.some(s=>s.value.baseBp===e.baseBp && s.value.mainPct===e.mainPct && Math.abs(s.value.main-e.main)<=2);
  const alone=own.alone?.estimate;
  if (alone && other(alone)) states.push({value:alone,cost:estimate ? 1 : 0,change:estimate ? 'roster' : undefined});
  for (const mate of mates) {
    const e=mate.result?.estimate;
    if (e && other(e))
      states.push({value:e,cost:estimate ? 2 : 0,change:estimate ? 'roster' : undefined});
  }
  // Bonuses that the record of a sibling names. Its record can be as old as this one.
  const past:HiddenState[]=[];
  for (const {moment} of mates) if (moment && !moment.fitted && moment.changed.includes('roster') && other(moment.state) && past.push(moment.state))
    states.push({value:moment.state,cost:estimate ? 2 : 0,change:estimate ? 'roster' : undefined});
  // Roster level gives main stat, and a character that has not been played since shows the level of then.
  // Its roster can have finished a collection or two in the meantime as well.
  const lag=levelLag(own,mates);
  if (estimate && lag) for (const [i,more] of REWARDS.entries()) {
    const before={...estimate,main:estimate.main-lag-more};
    if (other(before)) states.push({value:before,cost:1+i/4,change:'roster',plain:true});
  }
  const stats:Option<number>[]=[{value:build.stats,cost:0}];
  if (own.offsets && staleStats(own.offsets)) for (const mate of mates) {
    if (mate.offsets && !staleStats(mate.offsets) && !stats.some(s=>s.value===mate.build.stats))
      stats.push({value:mate.build.stats,cost:1,change:'stats'});
  }
  // Any pet a roster can have, in place of the one on display, with or without the card collection.
  const bonuses=[...new Set([estimate?.statBonus ?? 0,0,175,...[...PET_STATS,0].flatMap(pet=>[pet-shown,pet-shown+175])])];
  const key=(gems:Build['gems'])=>gems.map(g=>g.level).sort((a,b)=>a-b).join();
  const gems:Option<Build['gems']>[]=[], seen=new Set<string>();
  const offer=(value:Build['gems'],cost:number)=>{
    if (seen.has(key(value))) return;
    seen.add(key(value));
    gems.push({value,cost,change:key(value)===key(build.gems) ? undefined : 'gems'});
  };
  // Gems that AP names are evidence of their own, so the live list has to pay instead.
  if (own.result?.gemsHeld) offer(own.result.gemsHeld,0);
  offer(build.gems,own.result?.gemsHeld ? 1 : 0);
  offer([],2);
  for (const mate of mates) for (const list of [mate.build.gems,mate.result?.gemsHeld ?? []]) offer(list,2);
  // One gem taken out, or up to two gems of the list a level lower or higher.
  for (const {value:list} of [...gems]) {
    for (const [i] of list.entries()) offer(list.filter((_,k)=>k!==i),3);
    for (const by of [-1,1]) for (const [i] of list.entries()) {
      const once=list.map((g,k)=>k===i ? gemOf(g.level+by) : g);
      offer(once,2);
      for (const [j] of list.entries()) if (j>i) offer(once.map((g,k)=>k===j ? gemOf(g.level+by) : g),3);
    }
  }
  for (const set of GEM_SETS) if (set.full) offer(set.gems,3);

  let best:RecordedMoment|null=null, least=Infinity;
  const attempt=(cost:number, then:Build, state:HiddenState, changes:(RecordChange|undefined)[])=>{
    if (cost>=least) return;
    let at:HiddenState|null;
    try { at=exactState(then,state,official); } catch { return; }
    if (!at) return;
    least=cost;
    best={build:then,state:at,power:official,changed:[...new Set(changes.filter(c=>c!=null))]};
  };
  for (const s of states) for (const [i,statBonus] of bonuses.entries()) if (!i || !s.plain) for (const t of stats) for (const g of gems)
    attempt(s.cost+Number(i>0)+t.cost+g.cost,{...build,stats:t.value,gems:g.value},{...s.value,statBonus},
      [i>0 ? 'pet' : undefined,s.change,t.change,g.change]);

  // The rest is about the roster alone. Each of these has many values, so nothing else may change with it.
  const worn=own.result?.gemsHeld ? [own.result.gemsHeld,build.gems] : [build.gems];
  const known=states.filter(s=>!s.plain).map(s=>s.value);
  // Other readings that AP allows. A single profile often has several.
  const read=(own.result?.states ?? []).filter(e=>!known.some(k=>k.baseBp===e.baseBp && k.mainPct===e.mainPct && k.main===e.main));
  for (const state of read) attempt(2,build,state,['roster']);
  for (const e of known) {
    for (const value of worn) {
      const then={...build,gems:value};
      // Fewer or more companions, with the same pet book.
      for (const total of COMPANIONS) attempt(2.5,then,{...e,baseBp:Math.round(100*e.mainPct)+total-100},['roster']);
      for (const step of STEPS) attempt(2.5,then,{...e,baseBp:e.baseBp+step},['roster']);
      // Before the first companion the pet book could be at any step, or missing.
      for (const mainPct of [0,.4,.7,1]) for (const statBonus of new Set([e.statBonus,0]))
        attempt(2.5,then,{...e,mainPct,baseBp:Math.round(100*mainPct)-100,statBonus},['roster']);
      // The main percentage of the book arrived after its basic attack.
      for (const mainPct of e.mainPct ? [0] : [1,.7,.4]) attempt(2.5,then,{...e,mainPct},['roster']);
    }
  }
  // Avatars change without touching anything else. Most people wear all four parts of one grade, or none.
  for (const e of known) for (const avatarPct of AVATARS) if (avatarPct!==build.avatarPct)
    attempt(avatarPct%4 ? 3 : 2.5,{...build,avatarPct},e,['avatar']);
  // Engravings come one by one while a character is being set up.
  const earlier=build.books.length ? otherBooks(build,mates) : [];
  for (const {books,steps} of earlier) for (const e of known) for (const statBonus of new Set([e.statBonus,0]))
    attempt(2.5+steps+Number(statBonus!==e.statBonus),{...build,books},{...e,statBonus},['books',statBonus===e.statBonus ? undefined : 'pet']);
  // Small sets of values that give a wrong figure by chance about once in 5,000: another ability stone, a page that
  // still lists engravings from before they were finished, a core of the other grade, and stats from before the last potions.
  const slight:[Partial<Build>,RecordChange][]=[
    ...build.books.flatMap((b,i)=>STONES.filter(n=>n!==b.enhance).map((enhance):[Partial<Build>,RecordChange]=>
      [{books:build.books.map((k,j)=>j===i ? {...k,enhance} : k)},'books'])),
    ...build.books.some(b=>b.level<4) ? [[{books:build.books.map(b=>({...b,level:4}))},'books'] as [Partial<Build>,RecordChange]] : [],
    ...build.cores.map((c,i):[Partial<Build>,RecordChange]=>[{cores:build.cores.map((k,j)=>j===i ? {...c,ancient:!c.ancient} : k)},'grid']),
    ...FULL_STATS.map(n=>n-(own.profile?.missingStats ?? 0)).filter(n=>n>build.stats && n-build.stats<120)
      .map((stats):[Partial<Build>,RecordChange]=>[{stats},'stats']),
  ];
  for (const [then,change] of slight) for (const e of known) attempt(2.5,{...build,...then},e,[change]);
  // The orb with a basic attack was put on after the record.
  if (own.orbFlat) for (const e of known) for (const statBonus of new Set([e.statBonus,...bonuses]))
    attempt(2.5+Number(statBonus!==e.statBonus),{...build,flat:build.flat-own.orbFlat},{...e,statBonus},['orb',statBonus===e.statBonus ? undefined : 'pet']);
  // Gems that are not listed were named by their total alone, and other lists add up to the same total.
  if (estimate && own.result?.gemsHeld) for (const list of sameTotal(own.result.gemsHeld))
    attempt(2,{...build,gems:list},estimate,['gems']);
  // A display without cards does not say how many there are. 175 is the finished collection.
  if (estimate && own.profile && own.profile.missingStats>=175) {
    // The usual number of cards is part of the estimate only when it lacks them. Then their main stat moves along.
    const usual=youngCards(own.profile), assumed=usual!=null && estimate.statBonus>=usual ? usual : null;
    for (let cards=1;cards<175;cards++) attempt(2.5,build,{...estimate,statBonus:own.profile.missingStats-175+cards,
      main:estimate.main+(assumed==null ? 0 : MAIN_PER_CARD_STAT*(cards-assumed))},['stats']);
  }
  // AP and official CP are often of the same earlier day. Both have to fit then, which leaves room for more gems.
  if (own.profile && estimate) {
    const [ap]=prepare([own.profile],false), sum=(list:Gems)=>list.reduce((n,g)=>n+g.basePct,0), now=sum(build.gems);
    const bases:HiddenState[]=[];
    for (const e of known) for (const total of [e.baseBp+100,...COMPANIONS.map(n=>n+Math.round(100*e.mainPct))])
      if (knownBase(total,e.mainPct) && !bases.some(b=>b.main===e.main && b.mainPct===e.mainPct && b.baseBp===total-100)) bases.push({...e,baseBp:total-100});
    const sets=build.gems.length ? nearby(build.gems) : GEM_SETS.map(({gems})=>({gems,steps:1.5}));
    // Gems go from sibling to sibling, a few at a time.
    const pools=new Map(mates.flatMap(m=>[m.build.gems,m.result?.gemsHeld ?? [],m.moment?.build.gems ?? []]).map(list=>[listed(list),list]));
    for (const list of pools.values()) if (list.length) sets.push(...parts(list));
    // Without a list, AP names a total first and any even set of gems can be behind it.
    if (!build.gems.length && ap) for (let bp=5;bp<=1760;bp+=5)
      if (bases.some(e=>(explain(ap,{main:e.main,total:e.baseBp+100,mainPct:e.mainPct},bp/100)?.score ?? -Infinity)>=READABLE))
        for (const list of adjacent(bp)) sets.push({gems:list,steps:1.5});
    for (const {gems:list,steps} of sets) for (const e of bases) {
      // The siblings name the main stat to a point or two, and AP of another day can sit just past that.
      const reading=ap && explain(ap,{main:e.main,total:e.baseBp+100,mainPct:e.mainPct},sum(list)-now,2);
      if (!reading || reading.score<READABLE) continue;
      const same=known.some(k=>!past.includes(k) && k.baseBp===e.baseBp && k.mainPct===e.mainPct);
      attempt(1+steps+Number(!same)/2-reading.score/8,{...build,gems:list},{...e,statBonus:reading.loss},['gems',same ? undefined : 'roster']);
    }
  }
  // A gem of the grid was swapped since. AP names its attack level, official CP the rest.
  if (own.profile) for (const {build:then,steps} of otherGrids(own.profile)) {
    const [ap]=prepare([{...own.profile,build:then}],false);
    for (const mate of [...own.result?.estimate ? [own.result.estimate] : [],...mates.flatMap(m=>m.result?.estimate ?? [])])
      for (const total of [mate.baseBp+100,...COMPANIONS.map(n=>n+Math.round(100*mate.mainPct))]) {
        const same=total===mate.baseBp+100;
        // One or two profiles name the main stat to a few points only.
        for (const d of [0,-2,2,-4,4,-6,6]) {
          const main=mate.main+d, reading=ap && explain(ap,{main,total,mainPct:mate.mainPct});
          if (!reading || reading.score<READABLE) continue;
          attempt(2+steps+Number(!same)/2+Math.abs(d)/20-reading.score/8,then,{...mate,main,baseBp:total-100,statBonus:reading.loss},['grid',same ? undefined : 'roster']);
        }
      }
  }
  // A new orb gains paradise power by the week, so its share was between the least one and today's.
  if (!best && build.fixed>NEW_ORB && build.fixed<NEW_ORB+ORB_GAIN) for (const e of known) for (const statBonus of bonuses) {
    const level=build.gems[0]?.level, even=level!=null && build.gems.every(g=>g.level===level);
    // Fewer than eleven gems of one level are what is left of a full set.
    for (const list of even && build.gems.length<11 ? [build.gems,Array<Gems[number]>(11).fill(gemOf(level))] : [build.gems]) {
      let raw:number;
      try { ({raw}=evaluateBuild({...build,gems:list},{...e,statBonus})); } catch { continue; }
      const fixed=build.fixed-(raw-official-.005);
      if (fixed>=NEW_ORB && fixed<=build.fixed)
        attempt(4+Number(statBonus!==e.statBonus),{...build,gems:list,fixed},{...e,statBonus},['orb',list===build.gems ? undefined : 'gems',statBonus===e.statBonus ? undefined : 'pet']);
    }
  }
  // When the orbs of its siblings have grown since, so has this one, whatever else is different.
  if (!best && build.fixed>NEW_ORB && build.fixed<NEW_ORB+ORB_GAIN && mates.some(m=>m.moment && !m.moment.fitted && m.moment.changed.includes('orb')))
    for (const {books,steps} of earlier) for (const e of known) {
      let raw:number;
      try { ({raw}=evaluateBuild({...build,books},e)); } catch { continue; }
      const fixed=build.fixed-(raw-official-.005);
      if (fixed>=NEW_ORB && fixed<=build.fixed) attempt(5+steps,{...build,books,fixed},e,['books','orb']);
    }
  const gained=(own.orbFlat ?? 0)-NEW_ORB_FLAT;
  if (!best && gained>0 && gained<=ORB_FLAT_GAIN) for (const e of known) for (const statBonus of bonuses) {
    const then=(less:number)=>({...build,flat:build.flat-less}), at=(less:number)=>evaluateBuild(then(less),{...e,statBonus}).raw;
    let now:number, least:number;
    try { now=at(0); least=at(gained); } catch { continue; }
    if (official+.005>now || official+.005<least) continue;
    const less=Math.round(gained*(now-official-.005)/(now-least));
    attempt(4+Number(statBonus!==e.statBonus),then(less),{...e,statBonus},['orb',statBonus===e.statBonus ? undefined : 'pet']);
  }
  // A sibling that fits with the full card effect rules out another one.
  const full=mates.some(m=>m.power!=null && [m.result?.estimate,m.alone?.estimate].some(e=>{
    try { return !!e && !!exactState(m.build,e,m.power!); } catch { return false; }
  }));
  if (!full) for (const e of [...known,...read]) for (const cards of BUILD_RULES.cardEffects) {
    if (cards===BUILD_RULES.fullCards) continue;
    attempt(3,build,{...e,cards},['cards']);
    // Few cards can also mean no finished collection to be missing from the display.
    // Without its collection. A young roster has less than 175 to lose.
    const held=(own.profile && youngCards(own.profile)) ?? 175;
    if (e.statBonus>=held) attempt(3,build,{...e,main:e.main-MAIN_PER_CARD_STAT*held,statBonus:e.statBonus-held,cards},['cards']);
  }
  // The grid was emptied since, for a sibling to use. Early records had one that the game hands out.
  if (!best && estimate && build.role==='dealer' && build.cores.every(c=>!c.points)) for (const [cores,attackPct] of BUILD_RULES.starterGrids)
    attempt(3,{...build,attackPct,additionalPct:0,bossPct:0,cores:cores.map(([type,points])=>({type,points,ancient:false,active:true}))},estimate,['grid']);
  // One piece was refined since. Two pieces already give too many figures to tell them apart.
  if (!best) for (const {main,weapon,amplification,steps} of own.refines ?? []) for (const e of known) for (const statBonus of new Set([e.statBonus,e.statBonus%175 ? e.statBonus-160 : e.statBonus+160].filter(n=>n>=0)))
    attempt(3+steps/4+Number(statBonus!==e.statBonus),{...build,main:build.main+main,weapon:build.weapon+weapon,amplification:build.amplification+amplification},
      {...e,statBonus},['gear',statBonus===e.statBonus ? undefined : 'pet']);
  const found=best as RecordedMoment | null;
  const all=estimate && (!found || (found.changed.includes('gems') && found.changed.includes('roster'))) ?
    sharedGems(own,mates,estimate,official) : null;
  if (all || found) return all ?? found;
  const before=beforeRaise(own,mates,official) ?? setBefore(own,mates,official);
  if (before || !estimate) return before;
  // Whoever wears an orb of this season, or one with next to no paradise power, has just changed it. Those characters
  // miss by what an earlier orb adds and never the other way, and fit as soon as their record is renewed.
  if (own.orbFlat || (build.fixed>NEW_ORB && build.fixed<NEW_ORB+ORB_GAIN)) {
    const bare={...build,flat:build.flat-(own.orbFlat ?? 0),fixed:0};
    try {
      const fixed=official-evaluateBuild(bare,estimate).raw;
      if (fixed>Math.max(NEW_ORB,build.fixed) && fixed<=ORB_MAX)
        return {build:{...bare,fixed},state:estimate,power:official,changed:['orb'],fitted:true};
    } catch { /* No answer for this build. */ }
  }
  return null;
}

/**
 * The state of a character whose AP the API does not give: what most siblings agree on, with their
 * combat stats when the character shows none of its passives.
 */
export function borrowedState(own:Mate, mates:readonly Mate[]): {build:Build;state:HiddenState}|null {
  const count=new Map<string,{state:HiddenState;n:number}>();
  for (const mate of mates) {
    const state=mate.result?.estimate;
    if (!state) continue;
    const key=[state.main,state.baseBp,state.mainPct].join(), seen=count.get(key);
    if (seen) seen.n++; else count.set(key,{state,n:1});
  }
  const [most]=[...count.values()].sort((a,b)=>b.n-a.n);
  if (!most) return null;
  const awake=mates.find(m=>m.offsets && !staleStats(m.offsets) && m.result?.estimate?.statBonus===0);
  const stats=own.offsets && staleStats(own.offsets) && awake ? awake.build.stats : own.build.stats;
  return {build:{...own.build,stats},state:{...most.state,statBonus:0}};
}
