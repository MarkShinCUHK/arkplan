// Generated from lostark-score 83f05c442deef8067cb533ef1faf3f124b7908a7 by scripts/sync-score.mjs
// 2026-12-23 Part 2, experimental. Values in basis points unless noted.
export const BUILD_RULES = {
  // Dec 27: empirical priors for ambiguous AP inversions, not damage bonuses.
  roster: {
    frequentBp: new Set([44,50,54,64]),
    otherBp: new Set([0,14,20,34,56,60,62,66,70,74,76,80,82,84,86,90,92,102]),
    partialHp: new Set([3,4,5,5.8,6,9,11,12]),
    feastVitality: 6000,
    feastWeapon: 1800,
    displaySlack: .06,
    normalLimit: 2.4,
    noStatLimit: 1.65,
  },
  scale70: .0006469059 * 1.18,
  engravings: new Set([
    '원한','아드레날린','예리한 둔기','저주받은 인형','마나의 흐름','각성','전문의','구슬동자',
    '돌격대장','질량 증가','타격의 대가','중갑 착용','급소 타격','기습의 대가','속전속결',
    '폭발물 전문가','바리케이드','슈퍼 차지','결투의 대가','분쇄의 주먹','최대 마나 증가',
    '마나 효율 증가','안정된 상태','정기 흡수','정밀 단도','달인의 저력','에테르 포식자',
    '선수필승','승부사',
  ]),
  // Tested on mixed support loadouts. Not an exhaustive engraving classification.
  inactiveForSupport: new Set(['돌격대장','예리한 둔기','아드레날린','질량 증가']),
  inactiveForDealer: new Set(['신념의 강화','낙인의 흔적','생명']),
  amplificationDivisor: 14000,
  gem: {7:416, 8:477, 9:542, 10:610, 11:682, 12:719} as Record<number,number>,
  infusion: [
    [[11,15,18,37,50],[8,11,14,37,50]],
    [[33,45,56,111,150],[24,32,40,111,150]],
  ],
  supportWeights: [[65,6],[21,4],[97,12]],
  weaponSupport: [[63,68,74,80],[84,89,95,100]],
  // Only this grade and point count have been observed.
  indomitableAncient17: 250,
  dealerCores: new Set(['현란한 공격','불타는 일격','흡수의 일격','부수는 일격','재빠른 공격','안정적인 공격']),
  stage: {
    '해':[150,400,750], '달':[150,400,750], '별':[100,250,450],
    '현란한 공격':[50,100,270], '불타는 일격':[50,100,250],
    '흡수의 일격':[0,50,150], '부수는 일격':[0,50,150],
    '재빠른 공격':[0,50,150], '흐르는 마나':[0,50,150],
    '신념의 강화':[50,100,250], '낙인의 흔적':[50,100,250],
  } as Record<string,number[]>,
  pointBonus:[0,17,33,50],
} as const;
