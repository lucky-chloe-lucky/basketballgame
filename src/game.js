import { drawDinoFace } from './dinos.js'

// 간단한 효과음 (Web Audio)
class Sfx {
  constructor() { this.ctx = null; this.on = true }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (AC) this.ctx = new AC()
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume()
  }
  beep(freq, dur, type = 'sine', vol = 0.2) {
    if (!this.on) return
    this.ensure()
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(this.ctx.destination)
    o.start(t)
    o.stop(t + dur)
  }
  shoot() { this.beep(520, 0.12, 'square', 0.15); this.beep(720, 0.1, 'square', 0.1) }
  score() {
    const notes = [523, 659, 784, 1046]
    notes.forEach((f, i) => setTimeout(() => this.beep(f, 0.16, 'triangle', 0.22), i * 90))
  }
  miss() { this.beep(180, 0.18, 'sawtooth', 0.12) }
  bounce() { this.beep(300, 0.06, 'sine', 0.08) }
}

const TAU = Math.PI * 2
const deg = (d) => (d * Math.PI) / 180

export class Game {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.cb = callbacks // { onShotResult, onPlayerDone, onAimReady }
    this.sfx = new Sfx()
    this.raf = null
    this.last = 0
    this.particles = []
    this.popups = [] // 점수/문구 팝업
    this.running = false
    this.dino = null
    this.challenge = { sweepSpeed: 46, rimHeightBoost: 0 }
    this.phase = 'idle' // idle | aim | fly | resolve | done

    this.boundLoop = this.loop.bind(this)
    this.resize()
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.boundLoop)
    if (import.meta.env && import.meta.env.DEV) window.__game = this
  }

  setMuted(m) { this.sfx.on = !m }

  resize() {
    const rect = this.canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.W = rect.width
    this.H = rect.height
    this.canvas.width = Math.round(rect.width * dpr)
    this.canvas.height = Math.round(rect.height * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.computeLayout()
  }

  computeLayout() {
    const { W, H } = this
    this.floorY = H * 0.86
    this.rDino = Math.min(W * 0.1, 52)
    this.ballR = Math.max(W * 0.035, 14)
    this.playerX = W * 0.17
    // 발사 지점(손 위치)
    this.ox = this.playerX + this.rDino * 0.5
    this.oy = this.floorY - this.rDino * 1.7
    // 골대(백보드 + 림)
    this.backboardX = W * 0.9
    this.rimR = this.ballR * 1.7
    this.g = H * 1.7 // 중력 px/s^2
    this.minAngle = deg(28)
    this.maxAngle = deg(78)
  }

  // 한 선수의 턴 시작. challenge 로 난이도를 조절한다.
  setPlayer(dino, shots, challenge = {}) {
    this.dino = dino
    this.shotsTotal = shots
    this.shotIndex = 0
    this.made = 0
    this.challenge = {
      sweepSpeed: 46,
      rimHeightBoost: 0,
      ...challenge,
    }
    this.running = true
    this.startAim()
  }

  startAim() {
    this.phase = 'aim'
    // 골대 위치를 매 슛마다 살짝 랜덤 (난이도/재미)
    const { H } = this
    const heightBoost = this.challenge.rimHeightBoost || 0
    const hy = this.floorY - H * (0.34 + heightBoost + this.rand() * 0.14)
    this.rimY = hy
    this.hoopCenterX = this.backboardX - this.rimR
    // '정답' 각도: 공이 골대로 하강하며 떨어지도록(상승 중 통과 X) 계산.
    // 하강 도달 조건: tanθ > 2·dyUp/dx. 임계각보다 충분히 가파른 각을 고른다.
    const dx = this.hoopCenterX - this.ox
    const dyUp = this.oy - this.rimY
    const threshTan = (2 * dyUp) / dx
    const refTan = threshTan * (1.3 + this.rand() * 0.25) // 임계보다 30~55% 가파르게
    let refAngle = Math.atan(refTan)
    refAngle = Math.max(deg(40), Math.min(deg(76), refAngle))
    this.refAngle = refAngle
    this.launchV = this.solveSpeed(refAngle)
    // 조준 스윕
    this.angle = this.minAngle
    this.sweepDir = 1
    this.sweepSpeed = deg(this.challenge.sweepSpeed || 46) // 도/초
    this.ball = null
    this.resolveTimer = 0
    if (this.cb.onAimReady) this.cb.onAimReady()
  }

  // 가짜 난수 (Date/random 회피용 카운터 기반 + 시간 시드 혼합)
  rand() {
    this._seed = ((this._seed || 12345) * 1103515245 + 12345) & 0x7fffffff
    return this._seed / 0x7fffffff
  }

  // 주어진 각도로 골 중심을 통과하는 발사 속도
  solveSpeed(theta) {
    const dx = this.hoopCenterX - this.ox
    const dyUp = this.oy - this.rimY // 위로 양수
    const c = Math.cos(theta)
    const denom = 2 * c * c * (dx * Math.tan(theta) - dyUp)
    if (denom <= 0) return this.W * 1.4
    return Math.sqrt((this.g * dx * dx) / denom)
  }

  tap() {
    this.sfx.ensure()
    if (this.phase !== 'aim') return false
    this.launch()
    return true
  }

  launch() {
    this.phase = 'fly'
    const v = this.launchV
    this.ball = {
      x: this.ox,
      y: this.oy,
      vx: Math.cos(this.angle) * v,
      vy: -Math.sin(this.angle) * v,
      bounces: 0,
      scored: false,
      lastY: this.oy,
      lastX: this.ox,
      age: 0,
    }
    this.sfx.shoot()
  }

  expireAim() {
    if (this.phase !== 'aim') return false
    this.phase = 'resolve'
    this.resolveTimer = 0.9
    this.ball = null
    this.sfx.miss()
    this.popups.push({ x: this.ox + 40, y: this.oy - 20, t: 0.95, text: '시간 종료!', color: '#c8463e' })
    this.shotIndex++
    if (this.cb.onShotResult) {
      this.cb.onShotResult({
        made: false,
        shotIndex: this.shotIndex,
        shotsTotal: this.shotsTotal,
        totalMade: this.made,
        timedOut: true,
      })
    }
    return true
  }

  loop(now) {
    const dt = Math.min((now - this.last) / 1000, 0.033)
    this.last = now
    if (this.running) this.update(dt)
    this.render()
    this.raf = requestAnimationFrame(this.boundLoop)
  }

  update(dt) {
    if (this.phase === 'aim') {
      this.angle += this.sweepDir * this.sweepSpeed * dt
      if (this.angle >= this.maxAngle) { this.angle = this.maxAngle; this.sweepDir = -1 }
      if (this.angle <= this.minAngle) { this.angle = this.minAngle; this.sweepDir = 1 }
    } else if (this.phase === 'fly') {
      this.stepBall(dt)
    } else if (this.phase === 'resolve') {
      this.resolveTimer -= dt
      if (this.resolveTimer <= 0) this.nextShot()
    }
    // 파티클 / 팝업
    this.updateEffects(dt)
  }

  stepBall(dt) {
    const b = this.ball
    // 안정성을 위해 서브스텝
    const steps = 3
    const h = dt / steps
    for (let s = 0; s < steps; s++) {
      b.lastX = b.x; b.lastY = b.y
      b.vy += this.g * h
      b.x += b.vx * h
      b.y += b.vy * h
      this.checkCollisions(b)
      if (b.scored || b.dead) break
    }
    b.age += dt
    if (b.age > 6) b.dead = true
    if (b.scored) this.endShot(true)
    else if (b.dead) this.endShot(false)
  }

  checkCollisions(b) {
    const r = this.ballR
    // 바닥
    if (b.y + r >= this.floorY) {
      b.y = this.floorY - r
      b.vy = -b.vy * 0.55
      b.vx *= 0.8
      b.bounces++
      if (Math.abs(b.vy) > 60) this.sfx.bounce()
      if (b.bounces >= 3 || Math.abs(b.vy) < 50) b.dead = true
    }
    // 화면 밖
    if (b.x - r > this.W + 40 || b.x + r < -40) b.dead = true

    // 백보드 (수직판): backboardX 위치, rimY 위쪽으로 board
    const boardTop = this.rimY - this.H * 0.16
    const boardBot = this.rimY + r
    if (b.x + r >= this.backboardX && b.lastX + r < this.backboardX &&
        b.y > boardTop && b.y < boardBot) {
      b.x = this.backboardX - r
      b.vx = -Math.abs(b.vx) * 0.55
      this.sfx.bounce()
    }

    // 림 통과 득점 판정: rimY 를 아래로 통과 + x 가 림 개구부 안
    const rimLeft = this.hoopCenterX - this.rimR
    const rimRight = this.backboardX
    if (!b.scored && b.lastY < this.rimY && b.y >= this.rimY && b.vy > 0) {
      if (b.x > rimLeft + r * 0.25 && b.x < rimRight - r * 0.1) {
        b.scored = true
        return
      }
    }
    // 앞쪽 림(원형 점) 충돌 → 튕김
    this.rimEdgeBounce(b, rimLeft, this.rimY)
  }

  rimEdgeBounce(b, px, py) {
    // 공이 림 높이에 도달했을 때만 앞쪽 림과 충돌 (그 위를 지나는 깨끗한 슛은 통과)
    if (b.y < this.rimY - this.ballR * 0.4) return
    const r = this.ballR * 0.8
    const dx = b.x - px
    const dy = b.y - py
    const d = Math.hypot(dx, dy)
    if (d < r && d > 0.001) {
      const nx = dx / d, ny = dy / d
      const dot = b.vx * nx + b.vy * ny
      b.vx = (b.vx - 2 * dot * nx) * 0.6
      b.vy = (b.vy - 2 * dot * ny) * 0.6
      const push = r - d
      b.x += nx * push
      b.y += ny * push
      this.sfx.bounce()
    }
  }

  endShot(made) {
    if (this.phase !== 'fly') return
    this.phase = 'resolve'
    this.resolveTimer = made ? 1.1 : 0.9
    if (made) {
      this.made++
      this.sfx.score()
      this.spawnConfetti(this.hoopCenterX, this.rimY)
      this.popups.push({ x: this.hoopCenterX, y: this.rimY - 40, t: 1.1, text: this.pickPraise(), color: '#ff6b35' })
    } else {
      this.sfx.miss()
      this.popups.push({ x: this.ball.x, y: this.floorY - 60, t: 0.9, text: '앗! 아쉬워요', color: '#888' })
    }
    this.shotIndex++
    if (this.cb.onShotResult) this.cb.onShotResult({ made, shotIndex: this.shotIndex, shotsTotal: this.shotsTotal, totalMade: this.made })
  }

  pickPraise() {
    const arr = ['골인! 🦖', '나이스 슛!', '대단해요!', '공룡왕!', '슈퍼 슛!']
    return arr[Math.floor(this.rand() * arr.length)]
  }

  nextShot() {
    if (this.shotsTotal !== Infinity && this.shotIndex >= this.shotsTotal) {
      this.phase = 'done'
      if (this.cb.onPlayerDone) this.cb.onPlayerDone({ made: this.made, total: this.shotsTotal })
      return
    }
    this.startAim()
  }

  // ---------- 효과 ----------
  spawnConfetti(x, y) {
    const colors = ['#ff6b35', '#ffd23f', '#3bceac', '#5390f5', '#ee4b6a', '#a06cd5']
    for (let i = 0; i < 36; i++) {
      const a = this.rand() * TAU
      const sp = 80 + this.rand() * 240
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 120,
        t: 1 + this.rand(),
        size: 4 + this.rand() * 6,
        color: colors[Math.floor(this.rand() * colors.length)],
        rot: this.rand() * TAU,
        vr: (this.rand() - 0.5) * 12,
      })
    }
  }

  updateEffects(dt) {
    for (const p of this.particles) {
      p.vy += 480 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
      p.t -= dt
    }
    this.particles = this.particles.filter((p) => p.t > 0)
    for (const u of this.popups) { u.t -= dt; u.y -= 24 * dt }
    this.popups = this.popups.filter((u) => u.t > 0)
  }

  // ---------- 렌더 ----------
  render() {
    const { ctx, W, H } = this
    // 배경 (체육관 느낌 그라데이션)
    const grad = ctx.createLinearGradient(0, 0, 0, H)
    grad.addColorStop(0, '#fef0d9')
    grad.addColorStop(1, '#ffd9a8')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)

    this.drawFloor()
    this.drawHoop()
    this.drawPlayer()
    if (this.phase === 'aim') this.drawAim()
    if (this.ball && (this.phase === 'fly' || this.phase === 'resolve')) this.drawBall()
    this.drawParticles()
    this.drawPopups()
  }

  drawFloor() {
    const { ctx, W, H, floorY } = this
    ctx.fillStyle = '#d99a5b'
    ctx.fillRect(0, floorY, W, H - floorY)
    ctx.fillStyle = '#c9854a'
    ctx.fillRect(0, floorY, W, 6)
    // 바닥 라인
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(W * 0.4, floorY + 4)
    ctx.lineTo(W * 0.4, H)
    ctx.stroke()
  }

  drawHoop() {
    const { ctx, rimY, backboardX, hoopCenterX, rimR, H } = this
    const bw = Math.max(this.W * 0.05, 18)
    const bh = H * 0.17
    // 기둥
    ctx.fillStyle = '#9aa0a6'
    ctx.fillRect(backboardX + bw - 5, rimY - bh * 0.5, 10, H)
    // 백보드 (하얀 패널)
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#cf4d3f'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.roundRect(backboardX, rimY - bh, bw, bh + 10, 4)
    ctx.fill()
    ctx.stroke()
    // 백보드 사각 타겟 (림 바로 위)
    ctx.strokeStyle = '#e0563f'
    ctx.lineWidth = 3
    ctx.strokeRect(backboardX + bw * 0.18, rimY - bh * 0.42, bw * 0.64, bh * 0.34)

    // 림 (앞쪽 점 ~ 백보드)
    const rimLeft = hoopCenterX - rimR
    // 그물
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = 1.5
    const netH = rimR * 1.6
    for (let i = 0; i <= 6; i++) {
      const f = i / 6
      const topX = rimLeft + (backboardX - rimLeft) * f
      const botX = hoopCenterX + (topX - hoopCenterX) * 0.4
      ctx.beginPath()
      ctx.moveTo(topX, rimY)
      ctx.lineTo(botX, rimY + netH)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(rimLeft, rimY + netH * 0.5)
    ctx.lineTo(backboardX, rimY + netH * 0.5)
    ctx.stroke()
    // 림 (주황 막대)
    ctx.strokeStyle = '#ff6b1a'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(rimLeft, rimY)
    ctx.lineTo(backboardX, rimY)
    ctx.stroke()
    // 앞쪽 림 점 강조
    ctx.fillStyle = '#ff6b1a'
    ctx.beginPath()
    ctx.arc(rimLeft, rimY, 5, 0, TAU)
    ctx.fill()
  }

  drawPlayer() {
    const { ctx, playerX, floorY, rDino, dino } = this
    if (!dino) return
    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.15)'
    ctx.beginPath()
    ctx.ellipse(playerX, floorY - 4, rDino * 1.1, rDino * 0.3, 0, 0, TAU)
    ctx.fill()
    // 몸통
    ctx.fillStyle = dino.body
    ctx.beginPath()
    ctx.roundRect(playerX - rDino * 0.7, floorY - rDino * 1.5, rDino * 1.4, rDino * 1.5, rDino * 0.4)
    ctx.fill()
    ctx.fillStyle = dino.belly
    ctx.beginPath()
    ctx.roundRect(playerX - rDino * 0.4, floorY - rDino * 1.1, rDino * 0.8, rDino * 1.0, rDino * 0.3)
    ctx.fill()
    // 얼굴
    drawDinoFace(ctx, playerX, floorY - rDino * 1.9, rDino, dino, 1)
  }

  drawBall() {
    const { ctx, ballR } = this
    const b = this.ball
    ctx.save()
    ctx.translate(b.x, b.y)
    const angle = Math.atan2(b.vy, b.vx)
    ctx.rotate(angle * 0.3)
    // 농구공
    ctx.fillStyle = '#ef7d1a'
    ctx.beginPath()
    ctx.arc(0, 0, ballR, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = '#7a3b08'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(0, 0, ballR, 0, TAU); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(-ballR, 0); ctx.lineTo(ballR, 0); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, -ballR); ctx.lineTo(0, ballR); ctx.stroke()
    ctx.beginPath(); ctx.arc(-ballR * 1.3, 0, ballR * 1.3, -0.6, 0.6); ctx.stroke()
    ctx.beginPath(); ctx.arc(ballR * 1.3, 0, ballR * 1.3, Math.PI - 0.6, Math.PI + 0.6); ctx.stroke()
    ctx.restore()
  }

  drawAim() {
    const { ctx, ox, oy } = this
    const v = this.launchV
    let x = ox, y = oy
    let vx = Math.cos(this.angle) * v
    let vy = -Math.sin(this.angle) * v
    const dt = 0.03
    // 점선 궤적
    ctx.fillStyle = 'rgba(60,40,20,0.55)'
    let hitHoop = false
    for (let i = 0; i < 90; i++) {
      vy += this.g * dt
      x += vx * dt
      y += vy * dt
      if (y > this.floorY || x > this.W) break
      // 림 개구부로 '하강'하며 들어오면 정조준 (vy>0)
      if (vy > 0 && Math.abs(y - this.rimY) < 10 &&
          x > this.hoopCenterX - this.rimR && x < this.backboardX) {
        hitHoop = true
      }
      if (i % 3 === 0) {
        ctx.beginPath()
        ctx.arc(x, y, 3.5, 0, TAU)
        ctx.fill()
      }
    }
    // 조준 화살표 (손에서)
    const len = this.rDino * 1.4
    const ax = ox + Math.cos(this.angle) * len
    const ay = oy - Math.sin(this.angle) * len
    ctx.strokeStyle = hitHoop ? '#21c36b' : '#ff6b35'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(ox, oy)
    ctx.lineTo(ax, ay)
    ctx.stroke()
    // 화살촉
    ctx.fillStyle = hitHoop ? '#21c36b' : '#ff6b35'
    ctx.save()
    ctx.translate(ax, ay)
    ctx.rotate(-this.angle)
    ctx.beginPath()
    ctx.moveTo(0, 0); ctx.lineTo(-12, -7); ctx.lineTo(-12, 7)
    ctx.closePath(); ctx.fill()
    ctx.restore()
    // 골대 강조 (조준 맞으면 반짝)
    if (hitHoop) {
      ctx.strokeStyle = 'rgba(33,195,107,0.8)'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(this.hoopCenterX, this.rimY, this.rimR + 8, 0, TAU)
      ctx.stroke()
    }
  }

  drawParticles() {
    const { ctx } = this
    for (const p of this.particles) {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.globalAlpha = Math.min(1, p.t)
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6)
      ctx.restore()
    }
    ctx.globalAlpha = 1
  }

  drawPopups() {
    const { ctx } = this
    ctx.textAlign = 'center'
    for (const u of this.popups) {
      ctx.globalAlpha = Math.min(1, u.t)
      ctx.font = 'bold 30px system-ui, sans-serif'
      ctx.lineWidth = 5
      ctx.strokeStyle = 'white'
      ctx.strokeText(u.text, u.x, u.y)
      ctx.fillStyle = u.color
      ctx.fillText(u.text, u.x, u.y)
    }
    ctx.globalAlpha = 1
  }

  pause() { this.running = false }
  resume() { this.running = true; this.last = performance.now() }

  destroy() {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = null
    this.running = false
  }
}
