// Generated from lostark-score 6bf048287b6cdfba0ea4ab1b77ce7cf47e2100f9 by scripts/sync-score.mjs
// 2026-12-23 Part 2, experimental. Values in basis points unless noted.
export const BUILD_RULES = {
  // Dec 27: empirical weights for ambiguous AP inversions, not damage bonuses.
  roster: {
    feastVitality: 6000,
    feastWeapon: 1800,
    displaySlack: .01,
    mainSd: 45,
    outlier: -9,
    keep: 8,
    geneLevel: 260,
    petLevel: 250,
    // Below this no roster of the sample had a card collection worth a point.
    cardLevel: 90,
    // Median combat stats from cards that 319 younger rosters show, by roster level. 175 is a finished collection.
    youngCards: [[90,12],[110,36],[130,90],[150,122],[170,146],[190,160]],
    // Median main stat by roster level, 10,374 characters of 2,027 rosters.
    youngMain: [[20,550],[45,640],[60,730],[75,860],[90,1000],[110,1120],[130,1298],[150,1436],[170,1608],[190,1654],[210,1772],[230,1855],[250,1937],[270,2024]],
    // Roster level gives main stat on odd levels and vitality on even ones, 5 each (official
    // notice, 2019-10-23), and more at these levels. 140 is in the notice; the others are the
    // levels where the highest main stat or vitality of 3,451 rosters jumps.
    levelMain: [[140,25],[330,25],[370,25],[400,50]],
    levelVitality: [[340,25],[390,25]],
    // [count, main stat, vitality] of collection rewards, from the tables on namu.wiki (로스트아크/수집).
    // Rosters settled by AP confirm 25 and 50. Nearly everyone has the 10s, so those are nominal.
    rewards: {
      '이그네아의 징표': [[4,0,50],[7,50,0],[18,50,0]],
      '기억의 오르골': [[8,50,0]],
      '위대한 미술품': [[8,0,10],[14,10,0],[56,25,0]],
      '오르페우스의 별': [[1,10,0],[4,25,0],[9,0,25]],
      '섬의 마음': [[5,25,0]],
      '항해 모험물': [[10,10,0]],
      '거인의 심장': [[1,10,0]],
      '모코코 씨앗': [[250,0,10],[300,10,0]],
    } as Record<string,[count:number,main:number,vitality:number][]>,
    // Left after level and collections: [vitality, main stat, spread]. Both stop at the last row,
    // which a finished roster reaches and none of 3,451 passes.
    restMain: [[1150,786,40],[1250,924,40],[1350,1044,37],[1400,1108,30],[1450,1138,20],[1500,1178,25],
      [1550,1222,26],[1580,1243,25],[1610,1268,13],[1630,1278,8],[1641,1282,4]],
    // Share and spread of rosters far from that line, such as rewards left unclaimed.
    restTail: [.05,90],
    edge: -2,
    // Second pass for members the shared state does not explain.
    anchorSd: 8,
    poorFit: -4,
    goodFit: -3.3,
    rareFit: -7,
    // One member alone names its old gems only with an ordinary display.
    loneGems: -2,
    geneShift: -4,
    gainFit: 1.5,
    stepSd: 1,
    stepMax: 16,
    // Members of one roster settle within this many points of its main stat.
    mainSlack: 10,
    // Companion bonus in basis points, by share of rosters whose AP settles the state.
    companion: new Map([[0,.021],[34,.026],[36,.005],[44,.228],[50,.176],[54,.073],[56,.021],[60,.052],[62,.031],[64,.031],
      [66,.005],[68,.005],[70,.036],[72,.021],[74,.026],[76,.010],[78,.009],[80,.047],[82,.005],[84,.031],[86,.005],[90,.078],[92,.005],[96,.010],[98,.010],[102,.010],[108,.003],[110,.005]]),
    // Main-percentage gene, with the basic attack genes seen alongside it.
    genes: {
      1:{early:.2,late:.84,base:[[100,.92],[70,.05],[40,.01],[0,.02]]},
      .7:{early:.08,late:.05,base:[[100,.45],[70,.5],[0,.05]]},
      .4:{early:.05,late:.01,base:[[100,.3],[70,.3],[40,.3],[0,.1]]},
      0:{early:.67,late:.1,base:[[0,.5],[70,.3],[100,.15],[40,.05]]},
    } as Record<number,{early:number;late:number;base:[number,number][]}>,
    reading: {main4:-1,main5:-3,weapon1800:-1.6,weapon2400:-3.2,main3000:-4.5, main12000:-5,both:-5,unlikely:-5,
      petOff:-1,partialGene:-3,contradiction:-6},
  },
  // From 11,359 level 70 characters whose attack and official power must both come out to the last digit for one
  // whole main stat: 11,323 do with this value, and it is good to about 1 in 10^8.
  scale70: .00076334907,
  // Relative to level 70. The factor moves every five levels, the main stat every level.
  // Below 60 the steps are narrower: 56 equals 57 and 58 equals 59. Each was seen on one or two characters.
  levelBand: {50:.38913, 54:.510729, 56:.612091, 57:.612091, 58:.76511, 59:.76511, 60:.915874, 65:.95764, 70:1} as Record<number,number>,
  mainPerLevel: 5,
  // Settled by exact builds per role: full is 15% + 0.75% a step, none adds nothing.
  // A name absent from a role has no exact observation there and is unsupported.
  engravings: {
    dealer: {
      full: new Set(['원한','아드레날린','예리한 둔기','저주받은 인형','돌격대장','질량 증가','타격의 대가',
        '기습의 대가','속전속결','바리케이드','슈퍼 차지','결투의 대가','마나 효율 증가','안정된 상태',
        '정밀 단도','달인의 저력','에테르 포식자','약자 무시','추진력']),
      none: new Set(['선수필승','정기 흡수','번개의 분노','각성','중갑 착용',
        '전문의','긴급구조','불굴','여신의 가호','굳은 의지',
        // Seen only next to 구슬동자, whose own formula leaves exactly nothing for them.
        '급소 타격','최대 마나 증가',
        // 0.00 beside siblings that settle the roster, at one to four level and enhancement pairs each.
        '강령술','탈출의 명수','위기 모면']),
    },
    supporter: {
      full: new Set(['각성','구슬동자','마나의 흐름','전문의','중갑 착용','급소 타격','최대 마나 증가',
        '폭발물 전문가','분쇄의 주먹','위기 모면','정기 흡수']),
      none: new Set(['돌격대장','예리한 둔기','아드레날린','질량 증가','저주받은 인형','승부사','선수필승',
        // 0.0 within 0.1bp on three supporters of different rosters (0+0, 1+2, 4+7).
        '원한','타격의 대가',
        // 0.00 at 2+7 beside five exact siblings.
        '약자 무시',
        // 0.00 at 0+0, on a support class without an ark passive.
        '안정된 상태']),
    },
  },
  // Half of a full engraving for dealers.
  halfForDealer: new Set(['마나의 흐름','시선 집중','부러진 뼈']),
  // A sixth of a full one: 2.5% + 0.125% a step.
  sixth: {
    // 구슬동자 2+7 observed at 362.99 and 4+7 at 387.96, 분쇄의 주먹 4+0 at 300.
    dealer: new Set(['승부사','구슬동자','분쇄의 주먹']),
    // 1+0 at 263, 4+0 at 300 and 4+7 at 388, on three supporters.
    supporter: new Set(['마나 효율 증가']),
  },
  // The cooldown core: 0.00 on the one dealer seen above 10 points (relic 20).
  // 구원 18 and 불굴의 강화 19 are 0.00 together on one dealer beside five exact siblings.
  // 방어 at ancient 19 is -0.007 +/- 0.012 bp on a dealer whose AP fits to the unit beside two exact siblings.
  inactiveForDealer: new Set(['강철의 흔적','치명적인 흔적','신념의 강화','낙인의 흔적','생명','흐르는 마나','속도','구원','불굴의 강화','방어']),
  // Health, attack speed and rescue: nothing at relic 17 or 18.
  inactiveForSupporter: new Set(['생명','속도','구원']),
  // Esther weapons by ella stage. Seven rosters solved from AP alone give 1.080000 +/- 1e-6 at stage 4,
  // two dealers of different rosters 1.060000 at stage 3 and one dealer 1.040001 at stage 2. Stage 1 was not seen.
  esther: {2:1.04, 3:1.06, 4:1.08} as Record<number,number>,
  // The strongest representative effect of the card collection counts as damage. It belongs to the roster and
  // is always on, but neither AP nor the API shows it. scale70 holds the full 15% that nearly every roster has.
  fullCards: 15,
  // Every elemental damage figure in the official table of 12/23. 3, 6, 7, 8, 10, 11 and 0 were seen in official CP.
  // Grids that the game hands out step by step: [core, points] and the attack % of their gems. Dozens of characters
  // of the samples wear each of the later ones to the last level, 1,220 dealers the final one.
  starterGrids: [
    [[['해',10]],.16],
    [[['해',14]],.21],
    [[['해',14],['달',10]],.43],
    [[['해',14],['달',14]],.43],
    [[['해',14],['달',14],['별',10]],.65],
    [[['해',14],['달',14],['별',14]],.65],
    [[['해',14],['달',14],['별',14],['현란한 공격',17],['불타는 일격',17],['공격',17]],1.24],
    [[['해',17],['달',17],['별',17],['현란한 공격',17],['불타는 일격',17],['공격',17]],1.3],
  ] as [cores:[type:string,points:number][],attackPct:number][],
  cardEffects: [15,14,11,10,9,8,7,6,5,4,3.5,3,2,1.5,1,0],
  amplificationDivisor: 14000,
  // Basic attack percentage that each gem adds, by level. A shared collection of 11 repeats it.
  gemAttack: {1:0, 2:.05, 3:.1, 4:.2, 5:.3, 6:.45, 7:.6, 8:.8, 9:1, 10:1.2, 11:1.4, 12:1.6} as Record<number,number>,
  gem: {1:102, 2:148, 3:197, 4:248, 5:301, 6:357, 7:416, 8:477, 9:542, 10:610, 11:682, 12:719} as Record<number,number>,
  infusion: [
    [[11,15,18,37,50],[8,11,14,37,50]],
    [[33,45,56,111,150],[24,32,40,111,150]],
  ],
  supportWeights: [[65,6],[21,4],[97,12]],
  weaponSupport: [[63,68,74,80],[84,89,95,100]],
  dealerCores: new Set(['현란한 공격','불타는 일격','흡수의 일격','부수는 일격','재빠른 공격','안정적인 공격']),
  stage: {
    '해':[150,400,750], '달':[150,400,750], '별':[100,250,450],
    '현란한 공격':[50,100,270], '불타는 일격':[50,100,250],
    '흡수의 일격':[0,50,150], '부수는 일격':[0,50,150],
    '재빠른 공격':[0,50,150], '흐르는 마나':[0,50,150],
    // Settled at 17 points and above: 250.0 at ancient 17, 454.5 for a 20 and 17 pair.
    '불굴의 강화':[0,50,150], '강철의 흔적':[0,50,150],
    // 149.98 at relic 17 on two supporters of different rosters, 49.99 at 14 on a third.
    '치명적인 흔적':[0,50,150],
    // Supporters only: exactly nothing at 10 and 14 points, not seen higher.
    '방어':[0,0,NaN],
    '신념의 강화':[50,100,250], '낙인의 흔적':[50,100,250],
  } as Record<string,number[]>,
  pointBonus:[0,17,33,50],
} as const;
