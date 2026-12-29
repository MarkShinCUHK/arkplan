// Generated from lostark-score 61d5739ca3a999f66f0b9fbf803e8ba5fe7c5b27 by scripts/sync-score.mjs
import type { CoefficientTable } from './types';
export const DEFAULT_COEFFICIENTS: CoefficientTable = {
  "patchDate": "2026-12-23",
  "formulaVersion": "0.3.2-part2-partial",
  "status": "partial_verified_pending_high_pp_thunder_and_low_gems",
  "validationMeta": {
    "sampleCount": 389,
    "cleanSampleCount": 161,
    "mae": 0.00248,
    "maxAbsError": 0.01,
    "maxRelErrorPct": 0.00109,
    "unresolvedNotes": ""
  },
  "statDivisor": 6,
  "baseScale": 0.000763349,
  "flatRosterMainStat": 0,
  "attackAmplificationDivisor": 14000,
  "useProfileBaseAttackPower": false,
  "useProfileAttackPower": true,
  "rounding": {
    "baseAttackPower": "none",
    "finalDisplay": "round_half_up_2"
  },
  "characterLevelMultipliers": {
    "70": 1
  },
  "classModifiers": {
    "default": 1
  },
  "combatStatWeights": {
    "crit": 0.0003,
    "specialization": 0.0003,
    "swiftness": 0.0003,
    "prowess": 0.0003
  },
  "gems": {
    "poolMode": "additive",
    "damageLevelBonusPct": {
      "1": 0,
      "2": 0.66,
      "3": 1.34,
      "4": 2.48,
      "5": 3.01,
      "6": 3.57,
      "7": 4.16,
      "8": 4.77,
      "9": 5.42,
      "10": 6.1,
      "11": 6.82,
      "12": 7.19
    },
    "hasteLevelBonusPct": {
      "1": 0,
      "2": 0.66,
      "3": 1.34,
      "4": 2.48,
      "5": 3.01,
      "6": 3.57,
      "7": 4.16,
      "8": 4.77,
      "9": 5.42,
      "10": 6.1,
      "11": 6.82,
      "12": 7.19
    }
  },
  "engravings": {
    "poolMode": "multiplicative",
    "baseBonusPctByGradeAndName": {
      "유물": {
        "default": 15,
        "중갑 착용": 0
      }
    },
    "perLevelBonusPct": 0.75,
    "perEnhanceLevelBonusPct": 0.75
  },
  "equipmentPolishing": {
    "poolMode": "multiplicative_by_name",
    "effectWeights": {
      "극대화": 0.02,
      "숙련도": 0.02
    }
  },
  "weaponGradeModifiers": {
    "에스더": 1.08
  },
  "magicInfusion": {
    "effectWeights": {
      "스킬 위력": 1,
      "스킬 피해": 1
    },
    "skillPowerBossBonusRatio": 0.35
  },
  "bracelet": {
    "effectWeights": {}
  },
  "arkPassive": {
    "perStyleNodeBonusPct": 0,
    "styleNodeOverridesPct": {},
    "perStatPointBonusPct": 0
  },
  "arkGrid": {
    "corePointBonusPct": {},
    "corePointBonusByType": {
      "질서의 해": {
        "전설": {
          "10": 1.5,
          "14": 4
        },
        "유물": {
          "10": 1.5,
          "14": 4,
          "17": 7.5,
          "18": 7.67,
          "19": 7.83,
          "20": 8
        },
        "고대": {
          "10": 1.5,
          "14": 4,
          "17": 8.5,
          "18": 8.67,
          "19": 8.83,
          "20": 9
        }
      },
      "질서의 달": {
        "전설": {
          "10": 1.5,
          "14": 4
        },
        "유물": {
          "10": 1.5,
          "14": 4,
          "17": 7.5,
          "18": 7.67,
          "19": 7.83,
          "20": 8
        },
        "고대": {
          "10": 1.5,
          "14": 4,
          "17": 8.5,
          "18": 8.67,
          "19": 8.83,
          "20": 9
        }
      },
      "질서의 별": {
        "전설": {
          "10": 1,
          "14": 2.5
        },
        "유물": {
          "10": 1,
          "14": 2.5,
          "17": 4.5,
          "18": 4.67,
          "19": 4.83,
          "20": 5
        },
        "고대": {
          "10": 1,
          "14": 2.5,
          "17": 5.5,
          "18": 5.67,
          "19": 5.83,
          "20": 6
        }
      },
      "현란한 공격": {
        "전설": {
          "10": 0.5,
          "14": 1,
          "15": 1.17,
          "16": 1.33
        },
        "유물": {
          "10": 0.5,
          "14": 1,
          "15": 1.17,
          "16": 1.33,
          "17": 2.7,
          "18": 2.87,
          "19": 3.03,
          "20": 3.2
        },
        "고대": {
          "10": 0.5,
          "14": 1,
          "15": 1.17,
          "16": 1.33,
          "17": 3.7,
          "18": 3.87,
          "19": 4.03,
          "20": 4.2
        }
      },
      "불타는 일격": {
        "전설": {
          "10": 0.5,
          "14": 1,
          "15": 1.17,
          "16": 1.33
        },
        "유물": {
          "10": 0.5,
          "14": 1,
          "15": 1.17,
          "16": 1.33,
          "17": 2.5,
          "18": 2.67,
          "19": 2.83,
          "20": 3
        },
        "고대": {
          "10": 0.5,
          "14": 1,
          "15": 1.17,
          "16": 1.33,
          "17": 3.5,
          "18": 3.67,
          "19": 3.83,
          "20": 4
        }
      },
      "재빠른 공격": {
        "전설": {
          "10": 0,
          "14": 0.5,
          "15": 0.6667,
          "16": 0.8333
        },
        "유물": {
          "10": 0,
          "14": 0.5,
          "15": 0.6667,
          "16": 0.8333,
          "17": 1.5,
          "18": 1.67,
          "19": 1.83,
          "20": 2
        },
        "고대": {
          "10": 0,
          "14": 0.5,
          "15": 0.6667,
          "16": 0.8333,
          "17": 2.5,
          "18": 2.67,
          "19": 2.83,
          "20": 3
        }
      },
      "흡수의 일격": {
        "전설": {
          "10": 0,
          "14": 0.5,
          "15": 0.6667,
          "16": 0.8333
        },
        "유물": {
          "10": 0,
          "14": 0.5,
          "15": 0.6667,
          "16": 0.8333,
          "17": 1.5,
          "18": 1.67,
          "19": 1.83,
          "20": 2
        },
        "고대": {
          "10": 0,
          "14": 0.5,
          "15": 0.6667,
          "16": 0.8333,
          "17": 2.5,
          "18": 2.67,
          "19": 2.83,
          "20": 3
        }
      },
      "부수는 일격": {
        "전설": {
          "10": 0,
          "14": 0.5,
          "15": 0.6667,
          "16": 0.8333
        },
        "유물": {
          "10": 0,
          "14": 0.5,
          "15": 0.6667,
          "16": 0.8333,
          "17": 1.5,
          "18": 1.67,
          "19": 1.83,
          "20": 2
        },
        "고대": {
          "10": 0,
          "14": 0.5,
          "15": 0.6667,
          "16": 0.8333,
          "17": 2.5,
          "18": 2.67,
          "19": 2.83,
          "20": 3
        }
      }
    },
    "coreAdditiveEffectsByType": {
      "안정적인 공격": {
        "targetEffect": "추가 피해",
        "byGradeAndPoint": {
          "전설": {
            "10": 0,
            "14": 0.7,
            "15": 0.7,
            "16": 0.7
          },
          "유물": {
            "10": 0,
            "14": 0.7,
            "15": 0.7,
            "16": 0.7,
            "17": 2.1,
            "18": 2.33,
            "19": 2.56,
            "20": 2.79
          },
          "고대": {
            "10": 0,
            "14": 0.7,
            "15": 0.7,
            "16": 0.7,
            "17": 3.5,
            "18": 3.73,
            "19": 3.96,
            "20": 4.19
          }
        }
      }
    },
    "gemPoolMode": "multiplicative",
    "gemEffectWeights": {
      "보스 피해": 1,
      "보스 등급 이상 몬스터에게 주는 피해": 1,
      "추가 피해": 1,
      "공격력": 0
    }
  },
  "orb": {
    "enabled": true,
    "fixedDamageDivisorByName": {
      "운율의 파도 보주": 1200000,
      "확산하는 안개의 보주": 1000000,
      "타오르는 태양의 보주": 2000000,
      "생명의 대지 보주": 450000,
      "뇌운의 보주": 0
    },
    "flatBaseAtkByName": {
      "뇌운의 보주": {
        "base": 4250,
        "perParadisePower": 0.00037,
        "rounding": "floor"
      }
    }
  },
  "companion": {
    "couplingMode": "base_atk_pct"
  },
  "sanctification": {
    "enabled": false,
    "perLevelBonusPct": 0,
    "effectWeights": {}
  }
};
