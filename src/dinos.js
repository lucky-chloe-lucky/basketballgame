// 공룡 캐릭터 정의 + 얼굴 그리기 (선택화면 SVG / 게임 캔버스 공용)

export const DINOS = [
  { id: 'green',  name: '초록이', body: '#5ec56b', belly: '#bdeeb0', spike: '#3a9b48' },
  { id: 'blue',   name: '파랑이', body: '#4aa6e6', belly: '#bfe4fb', spike: '#2c7fc0' },
  { id: 'pink',   name: '분홍이', body: '#f48fb1', belly: '#ffd6e6', spike: '#d96d92' },
  { id: 'yellow', name: '노랑이', body: '#f4b740', belly: '#ffe7ad', spike: '#d6961e' },
  { id: 'purple', name: '보라돌이', body: '#a87bd1', belly: '#e3d0f5', spike: '#8657b6' },
  { id: 'red',    name: '빨강이', body: '#ea645c', belly: '#ffc9c5', spike: '#c8463e' },
]

export function getDino(id) {
  return DINOS.find((d) => d.id === id) || DINOS[0]
}

// 캔버스에 공룡 얼굴 그리기. (cx, cy) 중심, r = 얼굴 반지름.
// dir: 1이면 오른쪽 바라봄, -1이면 왼쪽.
export function drawDinoFace(ctx, cx, cy, r, dino, dir = 1) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(dir, 1)

  // 등 가시(스파이크)
  ctx.fillStyle = dino.spike
  for (let i = -1; i <= 1; i++) {
    const sx = i * r * 0.42
    const sy = -r * 0.78
    ctx.beginPath()
    ctx.moveTo(sx - r * 0.16, sy + r * 0.22)
    ctx.lineTo(sx, sy - r * 0.28)
    ctx.lineTo(sx + r * 0.16, sy + r * 0.22)
    ctx.closePath()
    ctx.fill()
  }

  // 머리
  ctx.fillStyle = dino.body
  ctx.beginPath()
  ctx.ellipse(0, 0, r, r * 0.92, 0, 0, Math.PI * 2)
  ctx.fill()

  // 주둥이(밝은색)
  ctx.fillStyle = dino.belly
  ctx.beginPath()
  ctx.ellipse(r * 0.42, r * 0.28, r * 0.5, r * 0.4, 0, 0, Math.PI * 2)
  ctx.fill()

  // 눈 (흰자)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(r * 0.18, -r * 0.18, r * 0.3, 0, Math.PI * 2)
  ctx.fill()
  // 눈동자
  ctx.fillStyle = '#2b2b2b'
  ctx.beginPath()
  ctx.arc(r * 0.28, -r * 0.16, r * 0.15, 0, Math.PI * 2)
  ctx.fill()
  // 눈 반짝임
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(r * 0.34, -r * 0.22, r * 0.05, 0, Math.PI * 2)
  ctx.fill()

  // 콧구멍
  ctx.fillStyle = '#2b2b2b'
  ctx.beginPath()
  ctx.arc(r * 0.62, r * 0.18, r * 0.06, 0, Math.PI * 2)
  ctx.fill()

  // 입(웃는 입)
  ctx.strokeStyle = '#2b2b2b'
  ctx.lineWidth = r * 0.08
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(r * 0.35, r * 0.38, r * 0.28, 0.1 * Math.PI, 0.7 * Math.PI)
  ctx.stroke()

  ctx.restore()
}

// 선택 화면용 SVG 문자열 (img/배경 없이 인라인 사용)
export function dinoSvg(dino, size = 96) {
  const { body, belly, spike } = dino
  return `
  <svg width="${size}" height="${size}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <g>
      <polygon points="28,30 36,8 44,30" fill="${spike}"/>
      <polygon points="46,28 54,4 62,28" fill="${spike}"/>
      <polygon points="64,30 72,10 80,30" fill="${spike}"/>
      <ellipse cx="50" cy="56" rx="40" ry="38" fill="${body}"/>
      <ellipse cx="66" cy="66" rx="22" ry="18" fill="${belly}"/>
      <circle cx="58" cy="46" r="13" fill="#fff"/>
      <circle cx="62" cy="47" r="6.5" fill="#2b2b2b"/>
      <circle cx="64.5" cy="44.5" r="2.2" fill="#fff"/>
      <circle cx="78" cy="64" r="2.8" fill="#2b2b2b"/>
      <path d="M58 72 q12 12 24 0" stroke="#2b2b2b" stroke-width="4" fill="none" stroke-linecap="round"/>
    </g>
  </svg>`
}
