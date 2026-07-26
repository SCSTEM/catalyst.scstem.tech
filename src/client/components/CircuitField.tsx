/* Circuit signature — hero/login only per DESIGN.md §6.
   Canvas sized to its container. Colors read from CSS vars so it re-tints
   on theme toggle. Pulse and transitions frozen under prefers-reduced-motion. */

import { useEffect, useRef } from "react";
import type * as React from "react";

type Segment = { x1: number; y1: number; x2: number; y2: number };
type Node = { x: number; y: number };
type Pulse = { segIndex: number; t: number; speed: number };

function getCssVar(el: HTMLElement, name: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim();
}

function buildGrid(
  width: number,
  height: number,
  step: number,
  keepOut: DOMRect | null,
): { segments: Segment[]; nodes: Node[] } {
  const segments: Segment[] = [];
  const nodeSet = new Set<string>();
  const cols = Math.floor(width / step);
  const rows = Math.floor(height / step);

  function blocked(x: number, y: number): boolean {
    if (!keepOut) {
      return false;
    }
    const pad = step * 0.8;
    return (
      x > keepOut.left - pad &&
      x < keepOut.right + pad &&
      y > keepOut.top - pad &&
      y < keepOut.bottom + pad
    );
  }

  for (let row = 1; row < rows; row++) {
    const y = row * step;
    let col = 0;
    while (col < cols - 1) {
      const len = 1 + Math.floor(Math.random() * 3);
      const x1 = col * step;
      const x2 = Math.min((col + len) * step, cols * step);
      if (!blocked((x1 + x2) / 2, y) && Math.random() > 0.35) {
        segments.push({ x1, y1: y, x2, y2: y });
        nodeSet.add(`${x1},${y}`);
        nodeSet.add(`${x2},${y}`);
      }
      col += len + 1;
    }
  }

  for (let col = 1; col < cols; col++) {
    const x = col * step;
    let row = 0;
    while (row < rows - 1) {
      const len = 1 + Math.floor(Math.random() * 3);
      const y1 = row * step;
      const y2 = Math.min((row + len) * step, rows * step);
      if (!blocked(x, (y1 + y2) / 2) && Math.random() > 0.45) {
        segments.push({ x1: x, y1, x2: x, y2 });
        nodeSet.add(`${x},${y1}`);
        nodeSet.add(`${x},${y2}`);
      }
      row += len + 1;
    }
  }

  const nodes: Node[] = Array.from(nodeSet).map((k) => {
    const [x, y] = k.split(",").map(Number);
    return { x, y };
  });

  return { segments, nodes };
}

export function CircuitField({
  className,
  keepOutRef,
}: {
  className?: string;
  keepOutRef?: React.RefObject<HTMLElement | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const rawCanvas = canvasRef.current;
    if (!rawCanvas) {
      return undefined;
    }
    const rawCtx = rawCanvas.getContext("2d");
    if (!rawCtx) {
      return undefined;
    }

    // Capture as explicitly non-null typed constants so closure bodies see
    // the correct types (TypeScript doesn't narrow const through closures).
    const canvas: HTMLCanvasElement = rawCanvas;
    const ctx: CanvasRenderingContext2D = rawCtx;

    const STEP = 60;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let animId = 0;
    let segments: Segment[] = [];
    let nodes: Node[] = [];
    let pulse: Pulse = { segIndex: 0, t: 0, speed: 0.004 };

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.offsetWidth;
      const h = canvas.offsetHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.scale(dpr, dpr);

      const keepOutEl = keepOutRef?.current;
      let localKeepOut: DOMRect | null = null;
      if (keepOutEl) {
        const keepOut = keepOutEl.getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();
        localKeepOut = new DOMRect(
          keepOut.left - canvasRect.left,
          keepOut.top - canvasRect.top,
          keepOut.width,
          keepOut.height,
        );
      }

      ({ segments, nodes } = buildGrid(w, h, STEP, localKeepOut));
      pulse = {
        segIndex: Math.floor(Math.random() * segments.length),
        t: 0,
        speed: 0.003 + Math.random() * 0.003,
      };

      // Setting canvas.width cleared the bitmap; without this, a resize under
      // reduced motion (no rAF loop) leaves the canvas blank.
      draw();
    }

    function draw() {
      const w = canvas.offsetWidth;
      const h = canvas.offsetHeight;
      ctx.clearRect(0, 0, w, h);

      const traceColor = getCssVar(canvas, "--trace");
      const traceStrong = getCssVar(canvas, "--trace-strong");
      const nodeColor = getCssVar(canvas, "--node");
      const pulseGlow = getCssVar(canvas, "--pulse-glow");

      ctx.strokeStyle = traceColor;
      ctx.lineWidth = 1;
      for (const seg of segments) {
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      }

      for (const node of nodes) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = traceColor;
        ctx.fill();
      }

      if (!reducedMotion && segments.length > 0) {
        const seg = segments[pulse.segIndex];
        if (seg) {
          const px = seg.x1 + (seg.x2 - seg.x1) * pulse.t;
          const py = seg.y1 + (seg.y2 - seg.y1) * pulse.t;

          ctx.strokeStyle = traceStrong;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(px, py);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(px, py, 4, 0, Math.PI * 2);
          ctx.fillStyle = nodeColor;
          ctx.fill();

          const grad = ctx.createRadialGradient(px, py, 0, px, py, 14);
          grad.addColorStop(0, pulseGlow);
          grad.addColorStop(1, "transparent");
          ctx.beginPath();
          ctx.arc(px, py, 14, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }

        pulse.t += pulse.speed;
        if (pulse.t >= 1) {
          pulse.segIndex = Math.floor(Math.random() * segments.length);
          pulse.t = 0;
          pulse.speed = 0.003 + Math.random() * 0.003;
        }
      }
    }

    function loop() {
      draw();
      if (!reducedMotion) {
        animId = requestAnimationFrame(loop);
      }
    }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    loop();

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, [keepOutRef]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: "block", width: "100%", height: "100%" }}
    />
  );
}
