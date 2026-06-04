// 게임 기록을 localStorage 에 저장/누적

const KEY = 'dino-bball-stats-v1'

const DEFAULTS = {
  totalGoals: 0,   // 누적 골(성공)
  totalShots: 0,   // 누적 슛(시도)
  bestStreak: 0,   // 최고 연속 골
  bestGame: 0,     // 한 게임(한 턴)에서 넣은 최고 골
  games: 0,        // 플레이한 게임(턴) 수
}

export function loadStats() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS }
  } catch {
    return { ...DEFAULTS }
  }
}

function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* 무시 */ }
  return s
}

// 슛 1회 기록 (made: 성공 여부, streakNow: 현재 연속 성공 수)
export function recordShot(made, streakNow) {
  const s = loadStats()
  s.totalShots += 1
  if (made) s.totalGoals += 1
  if (streakNow > s.bestStreak) s.bestStreak = streakNow
  return save(s)
}

// 한 게임(턴) 종료 기록 (made: 그 턴에 넣은 골 수)
export function recordGame(made) {
  const s = loadStats()
  s.games += 1
  if (made > s.bestGame) s.bestGame = made
  return save(s)
}

export function resetStats() {
  return save({ ...DEFAULTS })
}
