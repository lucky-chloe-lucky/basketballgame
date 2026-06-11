import React, { useEffect, useRef, useState, useCallback } from 'react'
import { DINOS, dinoSvg } from './dinos.js'
import { Game } from './game.js'
import { loadStats, recordShot, recordGame, resetStats } from './storage.js'

const SHOT_OPTIONS = [3, 5, 7]
const PARTY_SHOT_CLOCK_SECONDS = 6
const EMPTY_SOLO_STATS = { made: 0, attempts: 0, best: 0, streak: 0 }
const NICKNAME_LIMIT = 10

function createPlayer(dino, overrides = {}) {
  return {
    dino,
    nickname: dino.name,
    customName: false,
    ...overrides,
  }
}

function getPlayerName(player) {
  return player?.nickname?.trim() || player?.dino?.name || '선수'
}

function syncPlayerName(player, dino) {
  const currentName = player?.nickname?.trim()
  const keepCustomName = player?.customName && currentName
  return {
    ...player,
    dino,
    nickname: keepCustomName ? player.nickname : dino.name,
    customName: Boolean(keepCustomName),
  }
}

function getSoloLevelConfig(level) {
  const target = 2 + Math.floor(level / 2)
  const shots = target + 3
  const aimSeconds = Math.max(2.8, 6 - (level - 1) * 0.45)
  const sweepSpeed = 46 + (level - 1) * 6
  const rimHeightBoost = Math.min(0.02 * (level - 1), 0.12)
  return {
    level,
    target,
    shots,
    aimSeconds: Number(aimSeconds.toFixed(1)),
    sweepSpeed,
    rimHeightBoost,
  }
}

function formatClock(seconds) {
  return `${Math.max(0, seconds).toFixed(1)}초`
}

function DinoSvg({ dino, size = 84 }) {
  return <span className="dino-svg" style={{ width: size, height: size }}
    dangerouslySetInnerHTML={{ __html: dinoSvg(dino, size) }} />
}

export default function App() {
  const [screen, setScreen] = useState('home') // home | setup | play | results
  const [mode, setMode] = useState('solo')
  const [players, setPlayers] = useState([createPlayer(DINOS[0])])
  const [shots, setShots] = useState(5)
  const [muted, setMuted] = useState(false)
  const [lastResult, setLastResult] = useState(null)

  return (
    <div className="app">
      {screen === 'home' && (
        <Home
          muted={muted} setMuted={setMuted}
          onSolo={() => {
            setMode('solo')
            setPlayers([createPlayer(DINOS[0])])
            setLastResult(null)
            setScreen('setup')
          }}
          onParty={() => {
            setMode('party')
            setPlayers([createPlayer(DINOS[0]), createPlayer(DINOS[1])])
            setLastResult(null)
            setScreen('setup')
          }}
          onRecords={() => setScreen('records')}
        />
      )}
      {screen === 'records' && <Records onBack={() => setScreen('home')} />}
      {screen === 'setup' && (
        <Setup
          mode={mode} players={players} setPlayers={setPlayers}
          shots={shots} setShots={setShots}
          onBack={() => setScreen('home')}
          onStart={() => { setLastResult(null); setScreen('play') }}
        />
      )}
      {screen === 'play' && (
        <Play
          mode={mode} players={players} shots={shots} muted={muted}
          onQuit={() => setScreen('home')}
          onFinish={(result) => {
            if (result.players) setPlayers(result.players)
            setLastResult(result)
            setScreen('results')
          }}
        />
      )}
      {screen === 'results' && (
        <Results
          mode={mode}
          players={players}
          shots={shots}
          result={lastResult}
          onAgain={() => { setLastResult(null); setScreen('play') }}
          onHome={() => setScreen('home')}
        />
      )}
    </div>
  )
}

function Home({ onSolo, onParty, onRecords, muted, setMuted }) {
  return (
    <div className="screen home">
      <button className="mute-btn" onClick={() => setMuted(!muted)} aria-label="소리">
        {muted ? '🔇' : '🔊'}
      </button>
      <div className="bouncing-dinos">
        <DinoSvg dino={DINOS[0]} size={70} />
        <DinoSvg dino={DINOS[2]} size={88} />
        <DinoSvg dino={DINOS[3]} size={70} />
      </div>
      <h1 className="title">공룡 농구왕<span className="ball-emoji">🏀</span></h1>
      <p className="subtitle">각도를 맞춰 탭! 골을 넣어보세요</p>
      <div className="home-btns">
        <button className="big-btn primary" onClick={onSolo}>🦖 혼자 도전하기</button>
        <button className="big-btn secondary" onClick={onParty}>👨‍👩‍👧‍👦 가족이 함께하기</button>
        <button className="big-btn ghost" onClick={onRecords}>📊 내 기록 보기</button>
      </div>
      <p className="hint-small">웹·휴대폰 어디서나! 홈 화면에 추가하면 앱처럼 써요</p>
    </div>
  )
}

function Setup({ mode, players, setPlayers, shots, setShots, onBack, onStart }) {
  const isParty = mode === 'party'
  const [active, setActive] = useState(0)
  const activePlayer = players[active]

  const setCount = (n) => {
    const next = []
    for (let i = 0; i < n; i++) next.push(players[i] || createPlayer(DINOS[i % DINOS.length]))
    setPlayers(next)
    if (active >= n) setActive(n - 1)
  }

  const assign = (dino) => {
    const next = players.map((p, i) => (i === active ? syncPlayerName(p, dino) : p))
    setPlayers(next)
    if (isParty && active < players.length - 1) setActive(active + 1)
  }

  const changeNickname = (value) => {
    const nextName = value.slice(0, NICKNAME_LIMIT)
    const next = players.map((p, i) => (i === active
      ? { ...p, nickname: nextName, customName: nextName.trim() !== '' && nextName.trim() !== p.dino.name }
      : p))
    setPlayers(next)
  }

  const resetNickname = () => {
    const next = players.map((p, i) => (i === active
      ? { ...p, nickname: p.dino.name, customName: false }
      : p))
    setPlayers(next)
  }

  const usedIds = players.map((p) => p.dino.id)

  return (
    <div className="screen setup">
      <button className="back-btn" onClick={onBack}>← 뒤로</button>
      <h2 className="setup-title">{isParty ? '선수를 골라요!' : '공룡을 골라요!'}</h2>

      {isParty && (
        <div className="count-row">
          <span>인원</span>
          {[2, 3, 4].map((n) => (
            <button key={n} className={'pill ' + (players.length === n ? 'on' : '')}
              onClick={() => setCount(n)}>{n}명</button>
          ))}
        </div>
      )}

      {isParty && (
        <div className="slots">
          {players.map((p, i) => (
            <button key={i} className={'slot ' + (active === i ? 'on' : '')} onClick={() => setActive(i)}>
              <DinoSvg dino={p.dino} size={48} />
              <span className="slot-order">{i + 1}P</span>
              <span className="slot-name">{getPlayerName(p)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="dino-grid">
        {DINOS.map((d) => {
          const taken = isParty && usedIds.includes(d.id) && players[active].dino.id !== d.id
          const selected = players[active]?.dino.id === d.id
          return (
            <button key={d.id}
              className={'dino-card ' + (selected ? 'sel ' : '') + (taken ? 'taken' : '')}
              onClick={() => assign(d)}>
              <DinoSvg dino={d} size={72} />
              <span>{d.name}</span>
            </button>
          )
        })}
      </div>

      <div className="name-editor">
        <label className="name-label" htmlFor="nickname-input">
          {isParty ? `${active + 1}P 이름` : '내 이름'}
        </label>
        <div className="name-controls">
          <input
            id="nickname-input"
            className="name-input"
            type="text"
            maxLength={NICKNAME_LIMIT}
            value={activePlayer?.nickname ?? ''}
            onChange={(e) => changeNickname(e.target.value)}
            placeholder={activePlayer?.dino.name}
          />
          <button className="pill" onClick={resetNickname}>공룡 이름 쓰기</button>
        </div>
        <p className="name-hint">
          직접 별명을 적어도 되고, 그대로 두면 {activePlayer?.dino.name} 이름을 써요.
        </p>
      </div>

      {isParty ? (
        <div className="count-row shots-row">
          <span>슛 개수</span>
          {SHOT_OPTIONS.map((n) => (
            <button key={n} className={'pill ' + (shots === n ? 'on' : '')} onClick={() => setShots(n)}>{n}개</button>
          ))}
        </div>
      ) : (
        <div className="solo-rules">
          <strong>레벨 챌린지</strong>
          <span>각 레벨마다 목표 골 수, 허용 슛 수, 제한 시간이 조금씩 올라가요.</span>
        </div>
      )}

      <button className="big-btn primary start" onClick={onStart}>시작하기 ▶</button>
    </div>
  )
}

function Play({ mode, players, shots, muted, onQuit, onFinish }) {
  const canvasRef = useRef(null)
  const gameRef = useRef(null)
  const resultRef = useRef(players.map((p) => ({ ...p, made: 0 })))
  const turnIdxRef = useRef(0)
  const streakRef = useRef(0)
  const soloStatsRef = useRef({ ...EMPTY_SOLO_STATS })
  const soloLevelRef = useRef(1)
  const soloConfigRef = useRef(getSoloLevelConfig(1))
  const clockDeadlineRef = useRef(0)
  const clockLimitRef = useRef(mode === 'solo' ? soloConfigRef.current.aimSeconds : PARTY_SHOT_CLOCK_SECONDS)

  const [turnIdx, setTurnIdx] = useState(0)
  const [phase, setPhase] = useState('intro') // intro | playing | cleared
  const [live, setLive] = useState({ made: 0, shot: 0 })
  const [soloStats, setSoloStats] = useState({ ...EMPTY_SOLO_STATS })
  const [soloLevel, setSoloLevel] = useState(1)
  const [soloConfig, setSoloConfig] = useState(() => getSoloLevelConfig(1))
  const [shotClock, setShotClock] = useState(clockLimitRef.current)
  const [clockLimit, setClockLimit] = useState(clockLimitRef.current)
  const [clockActive, setClockActive] = useState(false)

  const startShotClock = useCallback(() => {
    const nextLimit = mode === 'solo' ? soloConfigRef.current.aimSeconds : PARTY_SHOT_CLOCK_SECONDS
    clockLimitRef.current = nextLimit
    clockDeadlineRef.current = performance.now() + nextLimit * 1000
    setClockLimit(nextLimit)
    setShotClock(nextLimit)
    setClockActive(true)
  }, [mode])

  useEffect(() => {
    const canvas = canvasRef.current
    const game = new Game(canvas, {
      onAimReady: () => startShotClock(),
      onShotResult: ({ made, shotIndex, totalMade }) => {
        setClockActive(false)
        setLive({ made: totalMade, shot: shotIndex })
        streakRef.current = made ? streakRef.current + 1 : 0
        recordShot(made, streakRef.current)
        if (mode === 'solo') {
          setSoloStats((prev) => {
            const streak = made ? prev.streak + 1 : 0
            const next = {
              made: prev.made + (made ? 1 : 0),
              attempts: prev.attempts + 1,
              best: Math.max(prev.best, streak),
              streak,
            }
            soloStatsRef.current = next
            return next
          })
        }
      },
      onPlayerDone: ({ made }) => {
        if (mode === 'solo') {
          const passed = made >= soloConfigRef.current.target
          if (passed) {
            const nextLevel = soloLevelRef.current + 1
            const nextConfig = getSoloLevelConfig(nextLevel)
            soloLevelRef.current = nextLevel
            soloConfigRef.current = nextConfig
            setSoloLevel(nextLevel)
            setSoloConfig(nextConfig)
            setLive({ made: 0, shot: 0 })
            setPhase('cleared')
            return
          }

          if (soloStatsRef.current.attempts > 0) recordGame(soloStatsRef.current.made)
          onFinish({
            mode: 'solo',
            players: resultRef.current.map((p) => ({ ...p })),
            soloRun: {
              reachedLevel: soloLevelRef.current,
              clearedLevels: Math.max(0, soloLevelRef.current - 1),
              totalMade: soloStatsRef.current.made,
              totalAttempts: soloStatsRef.current.attempts,
              bestStreak: soloStatsRef.current.best,
              stageMade: made,
              stageTarget: soloConfigRef.current.target,
            },
          })
          return
        }

        recordGame(made)
        resultRef.current[turnIdxRef.current].made = made
        const next = turnIdxRef.current + 1
        if (next >= players.length) {
          onFinish({
            mode: 'party',
            players: resultRef.current.map((p) => ({ ...p })),
          })
        } else {
          setTurnIdx(next)
          setLive({ made: 0, shot: 0 })
          setPhase('intro')
        }
      },
    })
    game.setMuted(muted)
    gameRef.current = game

    const ro = new ResizeObserver(() => game.resize())
    ro.observe(canvas)

    return () => { ro.disconnect(); game.destroy() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { turnIdxRef.current = turnIdx }, [turnIdx])
  useEffect(() => { gameRef.current?.setMuted(muted) }, [muted])

  useEffect(() => {
    if (!clockActive || phase !== 'playing') return undefined
    const timer = window.setInterval(() => {
      const game = gameRef.current
      if (!game || game.phase !== 'aim') return
      const left = Math.max(0, (clockDeadlineRef.current - performance.now()) / 1000)
      setShotClock(left)
      if (left <= 0) {
        setClockActive(false)
        game.expireAim()
      }
    }, 100)
    return () => window.clearInterval(timer)
  }, [clockActive, phase])

  const startTurn = () => {
    setPhase('playing')
    setLive({ made: 0, shot: 0 })

    if (mode === 'solo') {
      gameRef.current?.setPlayer(players[0].dino, soloConfigRef.current.shots, {
        sweepSpeed: soloConfigRef.current.sweepSpeed,
        rimHeightBoost: soloConfigRef.current.rimHeightBoost,
      })
      return
    }

    streakRef.current = 0
    setClockLimit(PARTY_SHOT_CLOCK_SECONDS)
    setShotClock(PARTY_SHOT_CLOCK_SECONDS)
    gameRef.current?.setPlayer(players[turnIdx].dino, shots)
  }

  const handleTap = useCallback((e) => {
    e.preventDefault()
    if (phase !== 'playing') return
    const launched = gameRef.current?.tap()
    if (launched) setClockActive(false)
  }, [phase])

  const handleQuit = () => {
    if (mode === 'solo' && soloStatsRef.current.attempts > 0) recordGame(soloStatsRef.current.made)
    onQuit()
  }

  const cur = mode === 'solo' ? players[0] : players[turnIdx]
  const curName = getPlayerName(cur)
  const prevLevelConfig = mode === 'solo' && soloLevel > 1 ? getSoloLevelConfig(soloLevel - 1) : null
  const clockRatio = clockLimit > 0 ? Math.max(0, Math.min(100, (shotClock / clockLimit) * 100)) : 0
  const dangerClock = shotClock <= Math.max(1.5, clockLimit * 0.3)

  return (
    <div className="screen play">
      <div className="hud">
        <button className="quit-btn" onClick={handleQuit}>✕</button>
        {mode === 'party' ? (
          <div className="hud-center">
            <DinoSvg dino={cur.dino} size={34} />
            <span className="hud-name">{curName}</span>
            <span className="hud-score">⭐ {live.made}</span>
            <span className="hud-shots">{live.shot}/{shots}</span>
          </div>
        ) : (
          <div className="hud-center hud-center-solo">
            <span className="hud-level">Lv.{soloLevel}</span>
            <span className="hud-name">{curName}</span>
            <span className="hud-score">🏀 {live.made}/{soloConfig.target}</span>
            <span className="hud-shots">{live.shot}/{soloConfig.shots} 슛</span>
            <span className="hud-shots">🔥 {soloStats.streak}연속</span>
          </div>
        )}
      </div>

      {phase === 'playing' && (
        <div className="shot-clock-row">
          <span className={'shot-clock-label ' + (dangerClock ? 'danger' : '')}>
            ⏱ {clockActive ? formatClock(shotClock) : '슛 진행 중'}
          </span>
          <div className="shot-clock-bar">
            <div
              className={'shot-clock-fill ' + (dangerClock ? 'danger' : '')}
              style={{ width: `${clockRatio}%` }}
            />
          </div>
        </div>
      )}

      <div className="canvas-wrap" onPointerDown={handleTap}>
        <canvas ref={canvasRef} className="game-canvas" />
        {phase === 'playing' && (
          <div className="tap-hint">화면을 <b>탭</b>하면 슛! 🏀</div>
        )}
      </div>

      {phase === 'intro' && mode === 'party' && (
        <div className="overlay">
          <div className="overlay-card">
            <DinoSvg dino={cur.dino} size={110} />
            <h2>{curName} 차례!</h2>
            <p>{turnIdx + 1}번 선수, 준비됐나요?</p>
            <p className="overlay-sub">샷 클락 {PARTY_SHOT_CLOCK_SECONDS}초 안에 슛해야 해요.</p>
            <button className="big-btn primary" onClick={startTurn}>시작 ▶</button>
          </div>
        </div>
      )}

      {phase === 'intro' && mode === 'solo' && (
        <div className="overlay">
          <div className="overlay-card">
            <DinoSvg dino={cur.dino} size={110} />
            <h2>레벨 {soloLevel}</h2>
            <p>{curName}의 도전!</p>
            <p>{soloConfig.target}골을 {soloConfig.shots}번 안에 넣어보세요.</p>
            <p className="overlay-sub">샷 클락 {soloConfig.aimSeconds}초 · 조준 속도 업!</p>
            <button className="big-btn primary" onClick={startTurn}>
              {soloLevel === 1 ? '도전 시작 ▶' : '계속 도전 ▶'}
            </button>
          </div>
        </div>
      )}

      {phase === 'cleared' && mode === 'solo' && prevLevelConfig && (
        <div className="overlay">
          <div className="overlay-card">
            <DinoSvg dino={cur.dino} size={110} />
            <h2>레벨 {prevLevelConfig.level} 클리어!</h2>
            <p>{prevLevelConfig.target}골 미션 성공! 다음은 더 빨라져요.</p>
            <p className="overlay-sub">
              다음 레벨: {soloConfig.target}골 / {soloConfig.shots}슛 / {soloConfig.aimSeconds}초
            </p>
            <button className="big-btn primary" onClick={startTurn}>다음 레벨 ▶</button>
          </div>
        </div>
      )}
    </div>
  )
}

function Records({ onBack }) {
  const [stats, setStats] = useState(() => loadStats())
  const [confirmReset, setConfirmReset] = useState(false)
  const rate = stats.totalShots > 0 ? Math.round((stats.totalGoals / stats.totalShots) * 100) : 0

  const doReset = () => { setStats(resetStats()); setConfirmReset(false) }

  return (
    <div className="screen records">
      <button className="back-btn" onClick={onBack}>← 뒤로</button>
      <h2 className="setup-title">📊 내 기록</h2>

      <div className="stat-hero">
        <div className="stat-hero-num">{stats.totalGoals}</div>
        <div className="stat-hero-label">🏀 누적 골</div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-num">{stats.bestGame}</div>
          <div className="stat-label">⭐ 1회 최고 점수</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{stats.bestStreak}</div>
          <div className="stat-label">🔥 최고 연속 골</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{rate}%</div>
          <div className="stat-label">🎯 성공률</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{stats.games}</div>
          <div className="stat-label">🎮 플레이 횟수</div>
        </div>
      </div>

      <p className="stat-sub">총 {stats.totalShots}번 던져서 {stats.totalGoals}골 성공!</p>

      {confirmReset ? (
        <div className="reset-confirm">
          <span>기록을 모두 지울까요?</span>
          <div className="reset-btns">
            <button className="pill danger" onClick={doReset}>네, 지워요</button>
            <button className="pill" onClick={() => setConfirmReset(false)}>취소</button>
          </div>
        </div>
      ) : (
        <button className="reset-link" onClick={() => setConfirmReset(true)}>기록 초기화</button>
      )}
    </div>
  )
}

function Results({ mode, players, shots, result, onAgain, onHome }) {
  if (mode === 'solo') {
    const soloRun = result?.soloRun
    if (!soloRun) {
      return (
        <div className="screen results">
          <h1 className="title">도전 종료! 🦖</h1>
          <button className="big-btn primary" onClick={onHome}>홈으로</button>
        </div>
      )
    }

    return (
      <div className="screen results">
        <h1 className="title">도전 종료! 🦖</h1>
        <div className="winner-box">
          <div className="winner">
            <DinoSvg dino={players[0].dino} size={100} />
            <div className="winner-name">{getPlayerName(players[0])}</div>
          </div>
          <div className="winner-label">
            {soloRun.clearedLevels > 0 ? `레벨 ${soloRun.clearedLevels}까지 돌파!` : '첫 레벨 아쉽게 종료!'}
          </div>
        </div>

        <div className="rank-list">
          <div className="rank-row top">
            <span className="rank-name">마지막 도전 레벨</span>
            <span className="rank-score">Lv.{soloRun.reachedLevel}</span>
          </div>
          <div className="rank-row">
            <span className="rank-name">총 성공 / 시도</span>
            <span className="rank-score">{soloRun.totalMade} / {soloRun.totalAttempts}</span>
          </div>
          <div className="rank-row">
            <span className="rank-name">최고 연속 성공</span>
            <span className="rank-score">{soloRun.bestStreak}연속</span>
          </div>
          <div className="rank-row">
            <span className="rank-name">마지막 레벨 기록</span>
            <span className="rank-score">{soloRun.stageMade} / {soloRun.stageTarget}골</span>
          </div>
        </div>

        <div className="result-btns">
          <button className="big-btn primary" onClick={onAgain}>다시 도전 🔄</button>
          <button className="big-btn secondary" onClick={onHome}>홈으로</button>
        </div>
      </div>
    )
  }

  const ranked = [...players].sort((a, b) => b.made - a.made)
  const topScore = ranked[0].made
  const winners = ranked.filter((p) => p.made === topScore)

  return (
    <div className="screen results">
      <h1 className="title">🏆 결과 발표!</h1>
      <div className="winner-box">
        {winners.map((w, i) => (
          <div key={i} className="winner">
            <div className="crown">👑</div>
            <DinoSvg dino={w.dino} size={100} />
            <div className="winner-name">{getPlayerName(w)}</div>
          </div>
        ))}
        <div className="winner-label">{winners.length > 1 ? '공동 우승!' : '우승!'}</div>
      </div>

      <div className="rank-list">
        {ranked.map((p, i) => (
          <div key={i} className={'rank-row ' + (p.made === topScore ? 'top' : '')}>
            <span className="rank-num">{i + 1}</span>
            <DinoSvg dino={p.dino} size={40} />
            <span className="rank-name">{getPlayerName(p)}</span>
            <span className="rank-score">{p.made} / {shots} 골</span>
          </div>
        ))}
      </div>

      <div className="result-btns">
        <button className="big-btn primary" onClick={onAgain}>다시 하기 🔄</button>
        <button className="big-btn secondary" onClick={onHome}>홈으로</button>
      </div>
    </div>
  )
}
