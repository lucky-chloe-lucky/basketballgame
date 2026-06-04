import React, { useEffect, useRef, useState, useCallback } from 'react'
import { DINOS, dinoSvg } from './dinos.js'
import { Game } from './game.js'
import { loadStats, recordShot, recordGame, resetStats } from './storage.js'

const SHOT_OPTIONS = [3, 5, 7]

function DinoSvg({ dino, size = 84 }) {
  return <span className="dino-svg" style={{ width: size, height: size }}
    dangerouslySetInnerHTML={{ __html: dinoSvg(dino, size) }} />
}

export default function App() {
  const [screen, setScreen] = useState('home') // home | setup | play | results
  const [mode, setMode] = useState('solo')
  const [players, setPlayers] = useState([{ dino: DINOS[0] }])
  const [shots, setShots] = useState(5)
  const [muted, setMuted] = useState(false)

  return (
    <div className="app">
      {screen === 'home' && (
        <Home
          muted={muted} setMuted={setMuted}
          onSolo={() => { setMode('solo'); setPlayers([{ dino: DINOS[0] }]); setScreen('setup') }}
          onParty={() => { setMode('party'); setPlayers([{ dino: DINOS[0] }, { dino: DINOS[1] }]); setScreen('setup') }}
          onRecords={() => setScreen('records')}
        />
      )}
      {screen === 'records' && <Records onBack={() => setScreen('home')} />}
      {screen === 'setup' && (
        <Setup
          mode={mode} players={players} setPlayers={setPlayers}
          shots={shots} setShots={setShots}
          onBack={() => setScreen('home')}
          onStart={() => setScreen('play')}
        />
      )}
      {screen === 'play' && (
        <Play
          mode={mode} players={players} shots={shots} muted={muted}
          onQuit={() => setScreen('home')}
          onFinish={(result) => { setPlayers(result); setScreen('results') }}
        />
      )}
      {screen === 'results' && (
        <Results
          mode={mode} players={players} shots={shots}
          onAgain={() => setScreen('play')}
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
        <button className="big-btn primary" onClick={onSolo}>🦖 혼자 연습하기</button>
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

  const setCount = (n) => {
    const next = []
    for (let i = 0; i < n; i++) next.push(players[i] || { dino: DINOS[i % DINOS.length] })
    setPlayers(next)
    if (active >= n) setActive(n - 1)
  }

  const assign = (dino) => {
    const next = players.map((p, i) => (i === active ? { ...p, dino } : p))
    setPlayers(next)
    if (isParty && active < players.length - 1) setActive(active + 1)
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
              <span>{i + 1}P</span>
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

      <div className="count-row shots-row">
        <span>슛 개수</span>
        {SHOT_OPTIONS.map((n) => (
          <button key={n} className={'pill ' + (shots === n ? 'on' : '')} onClick={() => setShots(n)}>{n}개</button>
        ))}
      </div>

      <button className="big-btn primary start" onClick={onStart}>시작하기 ▶</button>
    </div>
  )
}

function Play({ mode, players, shots, muted, onQuit, onFinish }) {
  const canvasRef = useRef(null)
  const gameRef = useRef(null)
  const resultRef = useRef(players.map((p) => ({ ...p, made: 0 })))
  const [turnIdx, setTurnIdx] = useState(0)
  const [phase, setPhase] = useState(mode === 'party' ? 'intro' : 'playing')
  const [live, setLive] = useState({ made: 0, shot: 0 }) // 현재 선수 진행
  const [soloStats, setSoloStats] = useState({ made: 0, attempts: 0, best: 0, streak: 0 })
  const streakRef = useRef(0)

  // 엔진 생성
  useEffect(() => {
    const canvas = canvasRef.current
    const game = new Game(canvas, {
      onShotResult: ({ made, shotIndex, totalMade }) => {
        setLive({ made: totalMade, shot: shotIndex })
        streakRef.current = made ? streakRef.current + 1 : 0
        recordShot(made, streakRef.current) // 누적 기록 저장
        if (mode === 'solo') {
          setSoloStats((s) => {
            const streak = made ? s.streak + 1 : 0
            return { made: s.made + (made ? 1 : 0), attempts: s.attempts + 1, best: Math.max(s.best, streak), streak }
          })
        }
      },
      onPlayerDone: ({ made }) => {
        recordGame(made) // 한 게임(턴) 결과 기록
        resultRef.current[turnIdxRef.current].made = made
        const next = turnIdxRef.current + 1
        if (next >= players.length) {
          onFinish(resultRef.current.map((p) => ({ ...p })))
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

    // solo 는 바로 시작
    if (mode === 'solo') game.setPlayer(players[0].dino, Infinity)

    return () => { ro.disconnect(); game.destroy() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // turnIdx 를 콜백에서 안전하게 참조
  const turnIdxRef = useRef(0)
  useEffect(() => { turnIdxRef.current = turnIdx }, [turnIdx])

  useEffect(() => { gameRef.current?.setMuted(muted) }, [muted])

  const startTurn = () => {
    setPhase('playing')
    setLive({ made: 0, shot: 0 })
    streakRef.current = 0
    gameRef.current.setPlayer(players[turnIdx].dino, shots)
  }

  const handleTap = useCallback((e) => {
    e.preventDefault()
    if (phase === 'playing') gameRef.current?.tap()
  }, [phase])

  const handleQuit = () => {
    if (mode === 'solo' && soloStats.made > 0) recordGame(soloStats.made)
    onQuit()
  }

  const cur = players[turnIdx]

  return (
    <div className="screen play">
      <div className="hud">
        <button className="quit-btn" onClick={handleQuit}>✕</button>
        {mode === 'party' ? (
          <div className="hud-center">
            <DinoSvg dino={cur.dino} size={34} />
            <span className="hud-name">{cur.dino.name}</span>
            <span className="hud-score">⭐ {live.made}</span>
            <span className="hud-shots">{live.shot}/{shots}</span>
          </div>
        ) : (
          <div className="hud-center">
            <span className="hud-score">⭐ {soloStats.made}/{soloStats.attempts}</span>
            <span className="hud-shots">🔥 {soloStats.streak}연속 (최고 {soloStats.best})</span>
          </div>
        )}
      </div>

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
            <h2>{cur.dino.name} 차례!</h2>
            <p>{turnIdx + 1}번 선수, 준비됐나요?</p>
            <button className="big-btn primary" onClick={startTurn}>시작 ▶</button>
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

function Results({ mode, players, shots, onAgain, onHome }) {
  if (mode === 'solo') {
    return (
      <div className="screen results">
        <h1 className="title">연습 끝! 🦖</h1>
        <button className="big-btn primary" onClick={onHome}>홈으로</button>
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
            <div className="winner-name">{w.dino.name}</div>
          </div>
        ))}
        <div className="winner-label">{winners.length > 1 ? '공동 우승!' : '우승!'}</div>
      </div>

      <div className="rank-list">
        {ranked.map((p, i) => (
          <div key={i} className={'rank-row ' + (p.made === topScore ? 'top' : '')}>
            <span className="rank-num">{i + 1}</span>
            <DinoSvg dino={p.dino} size={40} />
            <span className="rank-name">{p.dino.name}</span>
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
