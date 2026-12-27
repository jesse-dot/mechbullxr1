const STORAGE_KEY = 'mechbull_xr_progression_v1';

export const MODES = {
  rookie: {
    id: 'rookie',
    label: 'ROOKIE',
    subtitle: 'Warmup & wide balance',
    baseIntensity: 0.28,
    rampRate: 0.015,
    maxIntensity: 0.82,
    balanceTolerance: 1.32,
    attackMinInterval: 6.5,
    attackMaxInterval: 9.5,
    scoreRate: 45,
  },
  pro: {
    id: 'pro',
    label: 'PRO',
    subtitle: 'Layered spins & buck kicks',
    baseIntensity: 0.45,
    rampRate: 0.022,
    maxIntensity: 1.05,
    balanceTolerance: 1.0,
    attackMinInterval: 4.5,
    attackMaxInterval: 7.2,
    scoreRate: 65,
  },
  mad_bull: {
    id: 'mad_bull',
    label: 'MAD BULL',
    subtitle: 'Fierce reversals & rapid ramp',
    baseIntensity: 0.62,
    rampRate: 0.032,
    maxIntensity: 1.35,
    balanceTolerance: 0.84,
    attackMinInterval: 3.2,
    attackMaxInterval: 5.4,
    scoreRate: 90,
  },
  daily: {
    id: 'daily',
    label: 'DAILY',
    subtitle: 'Seeded Daily Rodeo',
    baseIntensity: 0.48,
    rampRate: 0.024,
    maxIntensity: 1.15,
    balanceTolerance: 0.96,
    attackMinInterval: 4.2,
    attackMaxInterval: 6.5,
    scoreRate: 75,
  },
};

export const BULL_SKINS = [
  {
    id: 'classic',
    name: 'Classic Brown',
    requirement: 'Unlocked by default',
    bodyColor: 0x6b3a1e,
    bodyRoughness: 0.72,
    bodyMetalness: 0.12,
    accentColor: 0xc98b44,
    saddleColor: 0x3a1c0d,
    hornColor: 0xe8dcc4,
    emissiveColor: 0x000000,
    emissiveIntensity: 0,
  },
  {
    id: 'chrome',
    name: 'Chrome Mech',
    requirement: 'Survive 16s in any ride',
    bodyColor: 0xcfd8e3,
    bodyRoughness: 0.18,
    bodyMetalness: 0.92,
    accentColor: 0x38bdf8,
    saddleColor: 0x1e293b,
    hornColor: 0xe2e8f0,
    emissiveColor: 0x0c4a6e,
    emissiveIntensity: 0.25,
  },
  {
    id: 'neon',
    name: 'Neon Cyber',
    requirement: 'Score 2,500+ pts in one ride',
    bodyColor: 0x111827,
    bodyRoughness: 0.35,
    bodyMetalness: 0.55,
    accentColor: 0x00f5ff,
    saddleColor: 0x2e1065,
    hornColor: 0xff2bd6,
    emissiveColor: 0x00e5ff,
    emissiveIntensity: 0.65,
  },
  {
    id: 'golden',
    name: 'Golden Champion',
    requirement: 'Beat 24s on Mad Bull',
    bodyColor: 0xf5b942,
    bodyRoughness: 0.22,
    bodyMetalness: 0.88,
    accentColor: 0xfff3b0,
    saddleColor: 0x7f1d1d,
    hornColor: 0xfefce8,
    emissiveColor: 0xb45309,
    emissiveIntensity: 0.28,
  },
];

export const ACHIEVEMENTS = [
  {
    id: 'club_8s',
    name: '8-Second Club',
    description: 'Survive 8 seconds on the bull',
  },
  {
    id: 'one_handed',
    name: 'One-Handed Legend',
    description: 'Ride 5s+ with one hand on the rope',
  },
  {
    id: 'no_hands',
    name: 'No-Hands Lunatic',
    description: 'Ride 3s+ completely hands-free',
  },
  {
    id: 'token_collector',
    name: 'Token Collector',
    description: 'Smack 5 tokens in a single ride',
  },
  {
    id: 'mad_bull_tamer',
    name: 'Mad Bull Tamer',
    description: 'Survive 16s+ on Mad Bull mode',
  },
];

export function getDailyDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createSeededRng(seedString) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedString.length; i += 1) {
    h ^= seedString.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createDefaultState() {
  return {
    selectedSkin: 'classic',
    unlockedSkins: ['classic'],
    unlockedAchievements: [],
    highScores: {
      rookie: [],
      pro: [],
      mad_bull: [],
      daily: [],
    },
    bestTimes: {
      rookie: 0,
      pro: 0,
      mad_bull: 0,
      daily: 0,
    },
    dailyBest: {
      date: getDailyDateString(),
      score: 0,
      time: 0,
    },
  };
}

export class ProgressionManager {
  constructor() {
    this.state = this._load();
    this._ensureDailyFresh();
  }

  _load() {
    const fallback = createDefaultState();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        ...fallback,
        ...parsed,
        unlockedSkins: Array.isArray(parsed.unlockedSkins)
          ? Array.from(new Set(['classic', ...parsed.unlockedSkins]))
          : ['classic'],
        unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
          ? Array.from(new Set(parsed.unlockedAchievements))
          : [],
        highScores: {
          ...fallback.highScores,
          ...(parsed.highScores ?? {}),
        },
        bestTimes: {
          ...fallback.bestTimes,
          ...(parsed.bestTimes ?? {}),
        },
        dailyBest: {
          ...fallback.dailyBest,
          ...(parsed.dailyBest ?? {}),
        },
      };
    } catch {
      return fallback;
    }
  }

  _save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota or private browsing errors gracefully.
    }
  }

  _ensureDailyFresh() {
    const today = getDailyDateString();
    if (this.state.dailyBest.date !== today) {
      this.state.dailyBest = { date: today, score: 0, time: 0 };
      this.state.highScores.daily = [];
      this.state.bestTimes.daily = 0;
      this._save();
    }
  }

  getDailyDate() {
    this._ensureDailyFresh();
    return this.state.dailyBest.date;
  }

  getDailyBest() {
    this._ensureDailyFresh();
    return structuredClone(this.state.dailyBest);
  }

  getTopScores(mode) {
    this._ensureDailyFresh();
    const list = this.state.highScores[mode] ?? [];
    return structuredClone(list);
  }

  getBestTime(mode) {
    this._ensureDailyFresh();
    return this.state.bestTimes[mode] ?? 0;
  }

  getSelectedSkinId() {
    return this.state.selectedSkin;
  }

  getSkinInfo(skinId = this.state.selectedSkin) {
    return BULL_SKINS.find((skin) => skin.id === skinId) ?? BULL_SKINS[0];
  }

  isSkinUnlocked(skinId) {
    return this.state.unlockedSkins.includes(skinId);
  }

  setSelectedSkin(skinId) {
    if (!this.isSkinUnlocked(skinId)) return false;
    this.state.selectedSkin = skinId;
    this._save();
    return true;
  }

  cycleSkin(direction = 1) {
    const idx = BULL_SKINS.findIndex((s) => s.id === this.state.selectedSkin);
    const total = BULL_SKINS.length;
    for (let step = 1; step <= total; step += 1) {
      const candidate = BULL_SKINS[(idx + step * direction + total) % total];
      if (this.isSkinUnlocked(candidate.id)) {
        this.state.selectedSkin = candidate.id;
        this._save();
        return candidate;
      }
    }
    return this.getSkinInfo();
  }

  getSkinsWithStatus() {
    return BULL_SKINS.map((skin) => ({
      ...skin,
      unlocked: this.isSkinUnlocked(skin.id),
      selected: skin.id === this.state.selectedSkin,
    }));
  }

  getUnlockedAchievements() {
    return ACHIEVEMENTS.filter((a) => this.state.unlockedAchievements.includes(a.id));
  }

  checkLiveUnlocks({ mode, score, time, tokensCollected, oneHandTime, noHandsTime }) {
    const newlyUnlockedSkins = [];
    const newlyUnlockedAchievements = [];

    const unlockSkin = (id) => {
      if (!this.state.unlockedSkins.includes(id)) {
        this.state.unlockedSkins.push(id);
        const info = this.getSkinInfo(id);
        if (info) newlyUnlockedSkins.push(info);
      }
    };

    const unlockAchievement = (id) => {
      if (!this.state.unlockedAchievements.includes(id)) {
        this.state.unlockedAchievements.push(id);
        const info = ACHIEVEMENTS.find((a) => a.id === id);
        if (info) newlyUnlockedAchievements.push(info);
      }
    };

    if (time >= 16) unlockSkin('chrome');
    if (score >= 2500) unlockSkin('neon');
    if (mode === 'mad_bull' && time >= 24) unlockSkin('golden');

    if (time >= 8) unlockAchievement('club_8s');
    if (oneHandTime >= 5) unlockAchievement('one_handed');
    if (noHandsTime >= 3) unlockAchievement('no_hands');
    if (tokensCollected >= 5) unlockAchievement('token_collector');
    if (mode === 'mad_bull' && time >= 16) unlockAchievement('mad_bull_tamer');

    if (newlyUnlockedSkins.length > 0 || newlyUnlockedAchievements.length > 0) {
      this._save();
    }

    return { newlyUnlockedSkins, newlyUnlockedAchievements };
  }

  recordRide({ mode, score, time, round, tokensCollected, oneHandTime, noHandsTime }) {
    this._ensureDailyFresh();
    const roundedScore = Math.round(score);
    const roundedTime = Number(time.toFixed(1));
    const unlocks = this.checkLiveUnlocks({
      mode,
      score: roundedScore,
      time: roundedTime,
      tokensCollected,
      oneHandTime,
      noHandsTime,
    });

    const prevBestTime = this.state.bestTimes[mode] ?? 0;
    const isNewBestTime = roundedTime > prevBestTime;
    if (isNewBestTime) {
      this.state.bestTimes[mode] = roundedTime;
    }

    const existing = this.state.highScores[mode] ?? [];
    const entry = {
      score: roundedScore,
      time: roundedTime,
      round,
      date: getDailyDateString(),
    };
    const sorted = [...existing, entry]
      .toSorted((a, b) => b.score - a.score || b.time - a.time)
      .slice(0, 5);

    const prevTopScore = existing[0]?.score ?? 0;
    const isNewBestScore = roundedScore > prevTopScore;
    this.state.highScores[mode] = sorted;

    if (mode === 'daily') {
      if (roundedScore > this.state.dailyBest.score) {
        this.state.dailyBest.score = roundedScore;
      }
      if (roundedTime > this.state.dailyBest.time) {
        this.state.dailyBest.time = roundedTime;
      }
    }

    this._save();

    return {
      ...unlocks,
      isNewBestScore,
      isNewBestTime,
      topScores: sorted,
      bestTime: this.state.bestTimes[mode],
    };
  }
}
