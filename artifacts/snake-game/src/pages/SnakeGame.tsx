import { useEffect, useRef, useState, useCallback } from "react";

const GRID_SIZE = 20;
const CELL_SIZE = 24;
const CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
const INITIAL_SPEED = 150;
const SPEED_INCREMENT = 3;

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
type Point = { x: number; y: number };

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

type GameState = "idle" | "running" | "paused" | "dead";

function randomFood(snake: Point[]): Point {
  let pos: Point;
  do {
    pos = {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
  } while (snake.some((s) => s.x === pos.x && s.y === pos.y));
  return pos;
}

function hslSnakeHead(score: number) {
  const hue = (120 + score * 2) % 360;
  return `hsl(${hue}, 90%, 55%)`;
}

function hslSnakeBody(index: number, total: number, score: number) {
  const hue = (120 + score * 2) % 360;
  const lightness = 45 + (index / total) * 15;
  return `hsl(${hue}, 80%, ${lightness}%)`;
}

export default function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const gameStateRef = useRef<GameState>("idle");
  const snakeRef = useRef<Point[]>([{ x: 10, y: 10 }]);
  const directionRef = useRef<Direction>("RIGHT");
  const nextDirectionRef = useRef<Direction>("RIGHT");
  const foodRef = useRef<Point>({ x: 15, y: 10 });
  const scoreRef = useRef(0);
  const highScoreRef = useRef(0);
  const particlesRef = useRef<Particle[]>([]);
  const animFrameRef = useRef<number>(0);
  const lastMoveRef = useRef(0);
  const speedRef = useRef(INITIAL_SPEED);
  const pulseRef = useRef(0);

  const [displayScore, setDisplayScore] = useState(0);
  const [displayHighScore, setDisplayHighScore] = useState(0);
  const [gameState, setGameState] = useState<GameState>("idle");

  const spawnParticles = useCallback((x: number, y: number, color: string) => {
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.5;
      const speed = 2 + Math.random() * 3;
      particlesRef.current.push({
        x: x * CELL_SIZE + CELL_SIZE / 2,
        y: y * CELL_SIZE + CELL_SIZE / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 1,
        color,
        size: 3 + Math.random() * 4,
      });
    }
  }, []);

  const drawGame = useCallback((timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const snake = snakeRef.current;
    const food = foodRef.current;
    const score = scoreRef.current;

    pulseRef.current = (pulseRef.current + 0.06) % (Math.PI * 2);

    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Draw background grid
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let y = 0; y < GRID_SIZE; y++) {
        const isEven = (x + y) % 2 === 0;
        ctx.fillStyle = isEven ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.08)";
        ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }

    // Draw food with glow and pulse
    const pulse = Math.sin(pulseRef.current) * 0.25 + 0.75;
    const foodX = food.x * CELL_SIZE + CELL_SIZE / 2;
    const foodY = food.y * CELL_SIZE + CELL_SIZE / 2;
    const glowR = Math.max(1, CELL_SIZE * 1.4 * pulse);
    const foodR = Math.max(1, CELL_SIZE * 0.4 * pulse);

    ctx.save();
    const glowGrad = ctx.createRadialGradient(foodX, foodY, 0, foodX, foodY, glowR);
    glowGrad.addColorStop(0, "rgba(255, 80, 80, 0.4)");
    glowGrad.addColorStop(1, "rgba(255, 80, 80, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(foodX, foodY, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = "#ff4444";
    ctx.shadowBlur = 16;
    const foodGrad = ctx.createRadialGradient(foodX - 2, foodY - 2, 0, foodX, foodY, foodR);
    foodGrad.addColorStop(0, "#ff9999");
    foodGrad.addColorStop(0.5, "#ff3333");
    foodGrad.addColorStop(1, "#cc0000");
    ctx.fillStyle = foodGrad;
    ctx.beginPath();
    ctx.arc(foodX, foodY, foodR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Draw snake
    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const px = seg.x * CELL_SIZE;
      const py = seg.y * CELL_SIZE;
      const pad = i === 0 ? 1 : 2;
      const radius = i === 0 ? 8 : 6;

      ctx.save();
      if (i === 0) {
        ctx.shadowColor = hslSnakeHead(score);
        ctx.shadowBlur = 18;
      }

      const color = i === 0 ? hslSnakeHead(score) : hslSnakeBody(i, snake.length, score);
      ctx.fillStyle = color;
      roundRect(ctx, px + pad, py + pad, CELL_SIZE - pad * 2, CELL_SIZE - pad * 2, radius);
      ctx.fill();

      // Shine
      if (i === 0) {
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        roundRect(ctx, px + pad + 3, py + pad + 3, CELL_SIZE - pad * 2 - 10, (CELL_SIZE - pad * 2) / 2 - 4, 4);
        ctx.fill();

        // Eyes
        const dir = directionRef.current;
        const eyeOffsets = getEyeOffsets(dir);
        ctx.fillStyle = "#111";
        ctx.shadowBlur = 0;
        for (const [ex, ey] of eyeOffsets) {
          ctx.beginPath();
          ctx.arc(px + CELL_SIZE / 2 + ex, py + CELL_SIZE / 2 + ey, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.8)";
          ctx.beginPath();
          ctx.arc(px + CELL_SIZE / 2 + ex + 0.8, py + CELL_SIZE / 2 + ey - 0.8, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#111";
        }
      }
      ctx.restore();
    }

    // Draw particles on overlay canvas
    const overlay = overlayCanvasRef.current;
    if (overlay) {
      const octx = overlay.getContext("2d");
      if (octx) {
        octx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        for (const p of particlesRef.current) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.12;
          p.life -= 0.03;
        }
        particlesRef.current = particlesRef.current.filter((p) => p.life > 0);
        for (const p of particlesRef.current) {
          const t = Math.max(0, p.life / p.maxLife);
          const r = Math.max(0.01, p.size * t);
          octx.save();
          octx.globalAlpha = t;
          octx.shadowColor = p.color;
          octx.shadowBlur = 8;
          octx.fillStyle = p.color;
          octx.beginPath();
          octx.arc(p.x, p.y, r, 0, Math.PI * 2);
          octx.fill();
          octx.restore();
        }
      }
    }

    if (gameStateRef.current === "running") {
      if (timestamp - lastMoveRef.current >= speedRef.current) {
        lastMoveRef.current = timestamp;
        moveSnake();
      }
    }

    animFrameRef.current = requestAnimationFrame(drawGame);
  }, [spawnParticles]);

  function moveSnake() {
    directionRef.current = nextDirectionRef.current;
    const head = snakeRef.current[0];
    const dir = directionRef.current;

    const newHead: Point = {
      x: head.x + (dir === "RIGHT" ? 1 : dir === "LEFT" ? -1 : 0),
      y: head.y + (dir === "DOWN" ? 1 : dir === "UP" ? -1 : 0),
    };

    // Wall collision — wrap around (classic snake)
    newHead.x = (newHead.x + GRID_SIZE) % GRID_SIZE;
    newHead.y = (newHead.y + GRID_SIZE) % GRID_SIZE;

    // Self collision
    const hitSelf = snakeRef.current.some((s) => s.x === newHead.x && s.y === newHead.y);
    if (hitSelf) {
      gameOver();
      return;
    }

    const newSnake = [newHead, ...snakeRef.current];
    const ateFood = newHead.x === foodRef.current.x && newHead.y === foodRef.current.y;

    if (ateFood) {
      scoreRef.current += 10;
      if (scoreRef.current > highScoreRef.current) {
        highScoreRef.current = scoreRef.current;
      }
      setDisplayScore(scoreRef.current);
      setDisplayHighScore(highScoreRef.current);
      spawnParticles(foodRef.current.x, foodRef.current.y, "#ff4444");
      foodRef.current = randomFood(newSnake);
      speedRef.current = Math.max(60, INITIAL_SPEED - scoreRef.current * SPEED_INCREMENT / 10);
    } else {
      newSnake.pop();
    }

    snakeRef.current = newSnake;
  }

  function gameOver() {
    gameStateRef.current = "dead";
    setGameState("dead");
    // Explode snake
    for (const seg of snakeRef.current) {
      spawnParticles(seg.x, seg.y, hslSnakeHead(scoreRef.current));
    }
    snakeRef.current = [];
  }

  const startGame = useCallback(() => {
    snakeRef.current = [{ x: 10, y: 10 }];
    directionRef.current = "RIGHT";
    nextDirectionRef.current = "RIGHT";
    foodRef.current = randomFood([{ x: 10, y: 10 }]);
    scoreRef.current = 0;
    particlesRef.current = [];
    speedRef.current = INITIAL_SPEED;
    setDisplayScore(0);
    gameStateRef.current = "running";
    setGameState("running");
  }, []);

  const togglePause = useCallback(() => {
    if (gameStateRef.current === "running") {
      gameStateRef.current = "paused";
      setGameState("paused");
    } else if (gameStateRef.current === "paused") {
      gameStateRef.current = "running";
      setGameState("running");
    }
  }, []);

  useEffect(() => {
    animFrameRef.current = requestAnimationFrame(drawGame);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [drawGame]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const dir = directionRef.current;
      switch (e.key) {
        case "ArrowUp":
        case "w":
        case "W":
          e.preventDefault();
          if (dir !== "DOWN") nextDirectionRef.current = "UP";
          break;
        case "ArrowDown":
        case "s":
        case "S":
          e.preventDefault();
          if (dir !== "UP") nextDirectionRef.current = "DOWN";
          break;
        case "ArrowLeft":
        case "a":
        case "A":
          e.preventDefault();
          if (dir !== "RIGHT") nextDirectionRef.current = "LEFT";
          break;
        case "ArrowRight":
        case "d":
        case "D":
          e.preventDefault();
          if (dir !== "LEFT") nextDirectionRef.current = "RIGHT";
          break;
        case " ":
          e.preventDefault();
          if (gameStateRef.current === "idle" || gameStateRef.current === "dead") {
            startGame();
          } else {
            togglePause();
          }
          break;
        case "Enter":
          if (gameStateRef.current === "idle" || gameStateRef.current === "dead") {
            startGame();
          }
          break;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [startGame, togglePause]);

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center select-none"
      style={{ background: "linear-gradient(135deg, #0f0f1a 0%, #1a0f2e 50%, #0f1a1a 100%)" }}
    >
      <div className="flex flex-col items-center gap-6">
        {/* Title */}
        <div className="text-center">
          <h1
            className="text-5xl font-black tracking-widest uppercase"
            style={{
              background: "linear-gradient(90deg, #4ade80, #22d3ee, #818cf8)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              textShadow: "none",
              filter: "drop-shadow(0 0 20px rgba(74,222,128,0.5))",
            }}
          >
            SNAKE
          </h1>
          <p className="text-gray-400 text-sm mt-1 tracking-widest uppercase">Classic Arcade</p>
        </div>

        {/* Score board */}
        <div className="flex gap-6">
          <ScoreCard label="SCORE" value={displayScore} color="#4ade80" />
          <ScoreCard label="BEST" value={displayHighScore} color="#f59e0b" />
        </div>

        {/* Game area */}
        <div className="relative" style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }}>
          {/* Glow border */}
          <div
            className="absolute inset-0 rounded-lg pointer-events-none"
            style={{
              boxShadow: "0 0 40px rgba(74,222,128,0.2), 0 0 80px rgba(74,222,128,0.1), inset 0 0 40px rgba(0,0,0,0.5)",
              border: "1px solid rgba(74,222,128,0.3)",
              borderRadius: 12,
              zIndex: 10,
            }}
          />

          {/* Background canvas */}
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            className="rounded-lg"
            style={{
              background: "linear-gradient(145deg, #0d1117 0%, #161b22 100%)",
              display: "block",
            }}
          />

          {/* Particle overlay canvas */}
          <canvas
            ref={overlayCanvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            className="absolute top-0 left-0 rounded-lg pointer-events-none"
            style={{ zIndex: 5 }}
          />

          {/* Overlay screens */}
          {gameState === "idle" && (
            <GameOverlay>
              <div className="text-5xl mb-2">🐍</div>
              <h2 className="text-2xl font-bold text-white mb-2">Готов играть?</h2>
              <p className="text-gray-400 text-sm mb-6">Управление: WASD или стрелки</p>
              <button
                onClick={startGame}
                className="px-8 py-3 rounded-full font-bold text-black text-lg transition-transform hover:scale-105 active:scale-95"
                style={{ background: "linear-gradient(90deg, #4ade80, #22d3ee)" }}
              >
                НАЧАТЬ ИГРУ
              </button>
            </GameOverlay>
          )}

          {gameState === "paused" && (
            <GameOverlay>
              <div className="text-5xl mb-2">⏸</div>
              <h2 className="text-2xl font-bold text-white mb-4">Пауза</h2>
              <button
                onClick={togglePause}
                className="px-8 py-3 rounded-full font-bold text-black text-lg transition-transform hover:scale-105 active:scale-95"
                style={{ background: "linear-gradient(90deg, #4ade80, #22d3ee)" }}
              >
                ПРОДОЛЖИТЬ
              </button>
            </GameOverlay>
          )}

          {gameState === "dead" && (
            <GameOverlay>
              <div className="text-5xl mb-2">💀</div>
              <h2 className="text-2xl font-bold text-white mb-1">Игра окончена</h2>
              <p className="text-gray-300 text-lg mb-1">
                Счёт: <span className="font-bold text-green-400">{displayScore}</span>
              </p>
              {displayScore >= displayHighScore && displayScore > 0 && (
                <p className="text-yellow-400 text-sm font-bold mb-4">🏆 Новый рекорд!</p>
              )}
              {displayScore < displayHighScore && (
                <p className="text-gray-400 text-sm mb-4">Рекорд: {displayHighScore}</p>
              )}
              <button
                onClick={startGame}
                className="px-8 py-3 rounded-full font-bold text-black text-lg transition-transform hover:scale-105 active:scale-95"
                style={{ background: "linear-gradient(90deg, #4ade80, #22d3ee)" }}
              >
                ИГРАТЬ СНОВА
              </button>
            </GameOverlay>
          )}
        </div>

        {/* Controls hint */}
        <div className="flex gap-4 text-gray-600 text-xs">
          <span>← → ↑ ↓ / WASD — движение</span>
          <span>·</span>
          <span>ПРОБЕЛ — пауза</span>
        </div>

        {/* Mobile controls */}
        <MobileControls onDir={(d) => {
          const cur = directionRef.current;
          if (d === "UP" && cur !== "DOWN") nextDirectionRef.current = "UP";
          if (d === "DOWN" && cur !== "UP") nextDirectionRef.current = "DOWN";
          if (d === "LEFT" && cur !== "RIGHT") nextDirectionRef.current = "LEFT";
          if (d === "RIGHT" && cur !== "LEFT") nextDirectionRef.current = "RIGHT";
          if (gameStateRef.current === "idle" || gameStateRef.current === "dead") startGame();
          if (gameStateRef.current === "paused") togglePause();
        }} />
      </div>
    </div>
  );
}

function ScoreCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div
      className="px-6 py-3 rounded-xl text-center"
      style={{
        background: "rgba(255,255,255,0.05)",
        border: `1px solid ${color}33`,
        boxShadow: `0 0 20px ${color}22`,
      }}
    >
      <div className="text-xs tracking-widest uppercase mb-1" style={{ color }}>
        {label}
      </div>
      <div className="text-2xl font-black text-white">{value}</div>
    </div>
  );
}

function GameOverlay({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center rounded-lg"
      style={{
        background: "rgba(0,0,0,0.82)",
        backdropFilter: "blur(4px)",
        zIndex: 20,
      }}
    >
      {children}
    </div>
  );
}

function MobileControls({ onDir }: { onDir: (d: Direction) => void }) {
  const btnStyle = {
    width: 52,
    height: 52,
    background: "rgba(255,255,255,0.07)",
    border: "1px solid rgba(255,255,255,0.15)",
    borderRadius: 12,
    color: "rgba(255,255,255,0.7)",
    fontSize: 22,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "all 0.1s",
    userSelect: "none" as const,
  };

  const handleTouch = (d: Direction) => (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    onDir(d);
  };

  return (
    <div className="flex flex-col items-center gap-1 mt-2">
      <button style={btnStyle} onTouchStart={handleTouch("UP")} onClick={handleTouch("UP")}>▲</button>
      <div className="flex gap-1">
        <button style={btnStyle} onTouchStart={handleTouch("LEFT")} onClick={handleTouch("LEFT")}>◀</button>
        <button style={{ ...btnStyle, background: "rgba(74,222,128,0.1)", border: "1px solid rgba(74,222,128,0.3)" }} onTouchStart={handleTouch("DOWN")} onClick={handleTouch("DOWN")}>▼</button>
        <button style={btnStyle} onTouchStart={handleTouch("RIGHT")} onClick={handleTouch("RIGHT")}>▶</button>
      </div>
    </div>
  );
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function getEyeOffsets(dir: Direction): [number, number][] {
  switch (dir) {
    case "RIGHT": return [[4, -4], [4, 4]];
    case "LEFT":  return [[-4, -4], [-4, 4]];
    case "UP":    return [[-4, -4], [4, -4]];
    case "DOWN":  return [[-4, 4], [4, 4]];
  }
}
