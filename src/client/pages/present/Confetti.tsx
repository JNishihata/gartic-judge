import { useEffect, useRef } from "react";

const COLORS = ["#ffd54f", "#ff5252", "#69f0ae", "#40c4ff", "#e040fb", "#ffffff"];
const PIECE_COUNT = 220;

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  color: string;
}

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

function makePiece(width: number, height: number): Piece {
  return {
    x: Math.random() * width,
    y: -Math.random() * height,
    vx: randomBetween(-1, 1),
    vy: randomBetween(2, 6),
    size: randomBetween(6, 14),
    angle: Math.random() * Math.PI,
    spin: randomBetween(-0.1, 0.1),
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  };
}

export function Confetti() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const fitToWindow = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    fitToWindow();

    const pieces = Array.from({ length: PIECE_COUNT }, () => makePiece(canvas.width, canvas.height));

    let frameId = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.spin;
        if (p.y > canvas.height + 20) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      frameId = requestAnimationFrame(draw);
    };
    draw();

    window.addEventListener("resize", fitToWindow);
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", fitToWindow);
    };
  }, []);

  return <canvas ref={canvasRef} className="p-confetti" />;
}
