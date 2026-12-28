// Generated from lostark-score 090291b055687d6109fa7305a35d5952d558aeb6 by scripts/sync-score.mjs
// 2026-12-23 Part 2, experimental. Values in basis points unless noted.
export const BUILD_RULES = {
  // Dec 27: empirical weights for ambiguous AP inversions, not damage bonuses.
  roster: {
    feastVitality: 6000,
    feastWeapon: 1800,
    displaySlack: .03,
    mainSd: 45,
    outlier: -9,
    keep: 8,
    geneLevel: 260,
    petLevel: 250,
    edge: -2,
    // Second pass for members the shared state does not explain.
    anchorSd: 8,
    poorFit: -4,
    goodFit: -3.3,
    rareFit: -7,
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
      staleGem:-4.6,petOff:-1,partialGene:-3,contradiction:-6},
  },
  scale70: .0006469059 * 1.18,
  // Relative to level 70. The factor moves every five levels, the main stat every level.
  // Below 60 it moves every level. 50 and 59 were seen on two characters, 54 and 57 on one.
  levelBand: {50:.38913, 54:.510729, 57:.612091, 59:.76511, 60:.91587, 65:.957637, 70:1} as Record<number,number>,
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
        '급소 타격','최대 마나 증가']),
    },
    supporter: {
      full: new Set(['각성','구슬동자','마나의 흐름','전문의','중갑 착용','급소 타격','최대 마나 증가',
        '폭발물 전문가','분쇄의 주먹','위기 모면','정기 흡수']),
      none: new Set(['돌격대장','예리한 둔기','아드레날린','질량 증가','저주받은 인형','승부사','선수필승',
        // 0.0 within 0.1bp on three supporters of different rosters (0+0, 1+2, 4+7).
        '원한']),
    },
  },
  // Settled on supporters only. A dealer carrying one is refused, not guessed;
  // both are exactly nothing at 10 points.
  supporterOnly: new Set(['불굴의 강화','구원']),
  // Half of a full engraving for dealers.
  halfForDealer: new Set(['마나의 흐름','시선 집중']),
  // The cooldown core: 0.00 on the one dealer seen above 10 points (relic 20).
  inactiveForDealer: new Set(['강철의 흔적','치명적인 흔적','신념의 강화','낙인의 흔적','생명','흐르는 마나','속도']),
  // Health, and attack speed: nothing at relic 18 and 17.
  inactiveForSupporter: new Set(['생명','속도']),
  // Seven rosters solved from AP alone: five give 1.080000 +/- 1e-6.
  estherWeapon: 1.08,
  amplificationDivisor: 14000,
  // Basic attack percentage that each gem adds, by level. A shared collection of 11 repeats it.
  gemAttack: {6:.45, 7:.6, 8:.8, 9:1, 10:1.2, 11:1.4, 12:1.6} as Record<number,number>,
  gem: {4:248, 5:301, 6:357, 7:416, 8:477, 9:542, 10:610, 11:682, 12:719} as Record<number,number>,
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
    '불굴의 강화':[NaN,50,150], '강철의 흔적':[0,NaN,150],
    // 149.98 at relic 17 on two supporters of different rosters, 49.99 at 14 on a third.
    '치명적인 흔적':[0,50,150],
    // Exactly nothing at 10 points (방어 at 14 as well), not seen higher.
    '구원':[0,NaN,NaN], '방어':[0,0,NaN],
    '신념의 강화':[50,100,250], '낙인의 흔적':[50,100,250],
  } as Record<string,number[]>,
  pointBonus:[0,17,33,50],
} as const;
