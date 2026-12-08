/**
 * EnvironmentEngine — Renders active Stage 4 environmental & musical particle effects
 * onto crisp pixel-art Canvas2D surfaces split by placement ('behind-characters' vs 'front-characters').
 * Always operates cleanly behind Stage 2 subtitles and never creates individual DOM particle nodes.
 */

import type {
  EnvironmentEffectConfig,
  EnvironmentEffectPlacement,
  RenderQualityLevel,
} from '../types/environmentEffect';
import {
  computeAudioBarLevels,
  computeAudioWaveSamples,
  stepEffectRuntime,
  type EffectRuntimeState,
} from './ParticleEngine';

export interface EnvironmentAudioBuffers {
  frequency?: Uint8Array | null;
  timeDomain?: Uint8Array | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export class EnvironmentEngine {
  private runtimes = new Map<string, EffectRuntimeState>();
  private barPeaks = new Map<string, number[]>();

  public pruneMissing(activeIds: Set<string>): void {
    for (const key of this.runtimes.keys()) {
      if (!activeIds.has(key)) {
        this.runtimes.delete(key);
      }
    }
    for (const key of this.barPeaks.keys()) {
      if (!activeIds.has(key)) {
        this.barPeaks.delete(key);
      }
    }
  }

  public stepAndRender(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    effects: EnvironmentEffectConfig[],
    placement: EnvironmentEffectPlacement,
    quality: RenderQualityLevel,
    deltaSec: number,
    timeSec: number,
    audioPulse: number,
    audioBuffers?: EnvironmentAudioBuffers | null,
  ): void {
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;

    const filtered = effects.filter((e) => e.enabled && e.placement === placement);
    if (filtered.length === 0) return;

    for (const effect of filtered) {
      let rt = this.runtimes.get(effect.id);
      if (!rt || rt.type !== effect.type) {
        rt = {
          effectId: effect.id,
          type: effect.type,
          particles: [],
          flashTimer: 1.4,
          flashIntensity: 0,
        };
      }
      rt = stepEffectRuntime(rt, effect, quality, deltaSec, width, height);
      this.runtimes.set(effect.id, rt);

      this.drawEffect(ctx, width, height, effect, rt, timeSec, deltaSec, audioPulse, audioBuffers);
    }
  }

  private drawEffect(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cfg: EnvironmentEffectConfig,
    rt: EffectRuntimeState,
    timeSec: number,
    deltaSec: number,
    audioPulse: number,
    audioBuffers?: EnvironmentAudioBuffers | null,
  ): void {
    const scalePx = Math.max(0.5, cfg.size);
    const baseOpacity = Math.max(0.05, Math.min(1, cfg.opacity));
    const beatBoost = 1 + audioPulse * 0.45;

    ctx.save();

    switch (cfg.type) {
      case 'rain':
      case 'heavy-rain':
      case 'storm': {
        if (cfg.type === 'storm' && rt.flashIntensity > 0.04) {
          ctx.fillStyle = `rgba(224, 242, 254, ${(rt.flashIntensity * baseOpacity * 0.45).toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }
        const streakLen = (cfg.type === 'rain' ? 10 : 16) * scalePx;
        const slant = cfg.type === 'storm' ? -5 * scalePx : -2 * scalePx;
        for (const p of rt.particles) {
          ctx.globalAlpha = Math.min(1, p.alpha * baseOpacity);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, Math.round(p.size * scalePx));
          ctx.beginPath();
          ctx.moveTo(Math.round(p.x), Math.round(p.y));
          ctx.lineTo(Math.round(p.x + slant), Math.round(p.y + streakLen));
          ctx.stroke();
        }
        break;
      }

      case 'snow':
      case 'dust':
      case 'light-particles':
      case 'fireflies': {
        for (const p of rt.particles) {
          const twinkle =
            cfg.type === 'fireflies' || cfg.type === 'light-particles'
              ? 0.45 + 0.55 * Math.abs(Math.sin(p.phase))
              : 1;
          const sz = Math.max(2, Math.round(p.size * scalePx * 1.8));
          ctx.globalAlpha = Math.min(1, p.alpha * baseOpacity * twinkle);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), sz, sz);
        }
        break;
      }

      case 'wind': {
        for (const p of rt.particles) {
          ctx.globalAlpha = Math.min(1, p.alpha * baseOpacity);
          ctx.fillStyle = p.color;
          const w = Math.max(8, Math.round(p.size * scalePx));
          const h = Math.max(1, Math.round(1.5 * scalePx));
          ctx.fillRect(Math.round(p.x), Math.round(p.y), w, h);
        }
        break;
      }

      case 'fog':
      case 'stage-smoke': {
        for (const p of rt.particles) {
          ctx.globalAlpha = Math.min(0.6, p.alpha * baseOpacity);
          ctx.fillStyle = p.color;
          const w = Math.round(p.size * scalePx * 1.4);
          const h = Math.round(p.size * scalePx * 0.45);
          ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y - h / 2), w, h);
        }
        break;
      }

      case 'leaves':
      case 'petals':
      case 'confetti': {
        for (const p of rt.particles) {
          const w = Math.max(3, Math.round(p.size * scalePx * 1.6));
          const h = Math.max(2, Math.round(p.size * scalePx * (0.7 + 0.5 * Math.abs(Math.cos(p.phase)))));
          ctx.globalAlpha = Math.min(1, p.alpha * baseOpacity);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), w, h);
        }
        break;
      }

      case 'butterflies':
      case 'seagulls': {
        for (const p of rt.particles) {
          const flap = Math.sin(p.phase * 3.5) > 0 ? 1 : -1;
          const s = Math.max(2, Math.round(p.size * scalePx * 0.7));
          const x = Math.round(p.x);
          const y = Math.round(p.y);
          ctx.globalAlpha = Math.min(1, p.alpha * baseOpacity);
          ctx.fillStyle = p.color;
          // Crisp 16-bit wing silhouette
          ctx.fillRect(x - s * 2, y + (flap > 0 ? -s : 0), s * 2, s);
          ctx.fillRect(x, y, s, s);
          ctx.fillRect(x + s, y + (flap > 0 ? -s : 0), s * 2, s);
        }
        break;
      }

      case 'stars':
      case 'sparkles': {
        for (const p of rt.particles) {
          const blink = 0.35 + 0.65 * Math.abs(Math.sin(p.phase));
          const s = Math.max(2, Math.round(p.size * scalePx * 1.6));
          const x = Math.round(p.x);
          const y = Math.round(p.y);
          ctx.globalAlpha = Math.min(1, p.alpha * baseOpacity * blink);
          ctx.fillStyle = p.color;
          ctx.fillRect(x, y, s, s);
          if (cfg.type === 'sparkles' && blink > 0.72) {
            ctx.fillRect(x - s, y, s * 3, Math.max(1, Math.floor(s / 2)));
            ctx.fillRect(x, y - s, Math.max(1, Math.floor(s / 2)), s * 3);
          }
        }
        break;
      }

      case 'shooting-stars':
      case 'meteors': {
        for (const p of rt.particles) {
          const head = Math.max(2, Math.round(p.size * scalePx * 1.4));
          const tailLen = (cfg.type === 'meteors' ? 22 : 28) * scalePx;
          ctx.globalAlpha = Math.min(1, p.alpha * baseOpacity);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, Math.round(head * 0.65));
          ctx.beginPath();
          ctx.moveTo(Math.round(p.x), Math.round(p.y));
          ctx.lineTo(Math.round(p.x - tailLen), Math.round(p.y - tailLen * 0.45));
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(p.x - head / 2), Math.round(p.y - head / 2), head, head);
        }
        break;
      }

      case 'clouds': {
        for (const p of rt.particles) {
          const w = Math.round(p.size * scalePx * 1.5);
          const h = Math.round(w * 0.34);
          const x = Math.round(p.x);
          const y = Math.round(p.y);
          ctx.globalAlpha = Math.min(0.85, p.alpha * baseOpacity);
          ctx.fillStyle = p.color;
          ctx.fillRect(x, y, w, h);
          ctx.fillRect(x + Math.round(w * 0.18), y - Math.round(h * 0.5), Math.round(w * 0.56), Math.round(h * 0.6));
        }
        break;
      }

      case 'lightning': {
        if (rt.flashIntensity > 0.05) {
          ctx.fillStyle = `rgba(224, 242, 254, ${(rt.flashIntensity * baseOpacity * 0.5).toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
          const bx = Math.round(width * (0.25 + ((Math.floor(timeSec * 3) * 37) % 50) / 100));
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = Math.min(1, rt.flashIntensity * 1.4);
          ctx.lineWidth = Math.max(2, Math.round(2.5 * scalePx));
          ctx.beginPath();
          ctx.moveTo(bx, 0);
          ctx.lineTo(bx - 16, height * 0.28);
          ctx.lineTo(bx + 12, height * 0.46);
          ctx.lineTo(bx - 10, height * 0.72);
          ctx.stroke();
        }
        break;
      }

      case 'waves':
      case 'foam':
      case 'water-reflections': {
        for (const p of rt.particles) {
          const bob = Math.round(Math.sin(p.phase) * 3);
          const w = Math.max(6, Math.round(p.size * scalePx * 1.4));
          const h = Math.max(2, Math.round(2.5 * scalePx));
          ctx.globalAlpha = Math.min(1, p.alpha * baseOpacity);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x), Math.round(p.y + bob), w, h);
        }
        break;
      }

      case 'concert-lights':
      case 'moving-spotlights':
      case 'light-beams': {
        const beamCount = Math.max(3, Math.min(8, Math.round(cfg.amount / 3)));
        const colors = ['#22c55e', '#38bdf8', '#a855f7', '#ec4899', '#facc15'];
        for (let b = 0; b < beamCount; b += 1) {
          const originX = (width / (beamCount + 1)) * (b + 1);
          const sway =
            Math.sin(timeSec * cfg.speed * 1.4 + b * 1.35) *
            width *
            (cfg.type === 'moving-spotlights' ? 0.24 : 0.14);
          const spread = (32 + 22 * scalePx) * beatBoost;
          ctx.globalAlpha = Math.min(0.65, baseOpacity * 0.36 * cfg.intensity * beatBoost);
          ctx.fillStyle = colors[b % colors.length];
          ctx.beginPath();
          ctx.moveTo(originX - 8, 0);
          ctx.lineTo(originX + 8, 0);
          ctx.lineTo(originX + sway + spread, height);
          ctx.lineTo(originX + sway - spread, height);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }

      case 'flashes': {
        for (const p of rt.particles) {
          const pulse = Math.sin(p.phase * 2.5);
          if (pulse < 0.84) continue;
          const r = Math.max(4, Math.round(p.size * scalePx * 0.55));
          ctx.globalAlpha = Math.min(1, (pulse - 0.84) * 6 * baseOpacity);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x - r), Math.round(p.y - 1), r * 2, 2);
          ctx.fillRect(Math.round(p.x - 1), Math.round(p.y - r), 2, r * 2);
        }
        break;
      }

      case 'fireworks': {
        for (const p of rt.particles) {
          const fade = Math.max(0, 1 - p.life / Math.max(0.1, p.maxLife));
          const sz = Math.max(2, Math.round(p.size * scalePx * 1.5));
          ctx.globalAlpha = Math.min(1, fade * baseOpacity);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), sz, sz);
        }
        break;
      }

      case 'vinyl-disc': {
        this.drawVinylDisc(ctx, width, height, cfg, timeSec, audioPulse, baseOpacity, scalePx);
        break;
      }

      case 'cassette-tape': {
        this.drawCassetteTape(ctx, width, height, cfg, timeSec, audioPulse, baseOpacity, scalePx);
        break;
      }

      case 'dvd-disc': {
        this.drawDvdDisc(ctx, width, height, cfg, timeSec, audioPulse, baseOpacity, scalePx);
        break;
      }

      case 'audio-wave': {
        this.drawAudioWave(
          ctx,
          width,
          height,
          cfg,
          timeSec,
          audioPulse,
          baseOpacity,
          scalePx,
          audioBuffers?.timeDomain,
        );
        break;
      }

      case 'audio-bars': {
        this.drawAudioBars(
          ctx,
          width,
          height,
          cfg,
          timeSec,
          deltaSec,
          audioPulse,
          baseOpacity,
          scalePx,
          audioBuffers?.frequency,
        );
        break;
      }

      case 'top-title': {
        this.drawTopTitle(ctx, width, height, cfg, baseOpacity, scalePx);
        break;
      }
    }

    ctx.restore();
  }

  private drawVinylDisc(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cfg: EnvironmentEffectConfig,
    timeSec: number,
    audioPulse: number,
    baseOpacity: number,
    scalePx: number,
  ): void {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = baseOpacity;

    const minDim = Math.min(width, height);
    const pulseScale = 1 + audioPulse * 0.04 * cfg.intensity;
    const radius = Math.max(22, minDim * 0.145 * scalePx * pulseScale);
    const cx = width * ((cfg.positionX ?? 14) / 100);
    const cy = height * ((cfg.positionY ?? 27) / 100);
    const angle = timeSec * cfg.speed * 1.95;
    const labelColor = cfg.titleColor || '#ef4444';

    ctx.save();
    ctx.translate(cx, cy);

    // Drop shadow behind vinyl
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = radius * 0.25;
    ctx.shadowOffsetY = radius * 0.07;
    ctx.fillStyle = '#0c0e14';
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Base vinyl gradient
    const baseGrad = ctx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius);
    baseGrad.addColorStop(0, '#1e2430');
    baseGrad.addColorStop(0.42, '#0b0d13');
    baseGrad.addColorStop(0.76, '#151923');
    baseGrad.addColorStop(0.95, '#090b10');
    baseGrad.addColorStop(1, '#262d3d');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Fine concentric vinyl grooves
    const grooveCount = 11;
    for (let g = 0; g < grooveCount; g += 1) {
      const gr = radius * (0.42 + (g / grooveCount) * 0.52);
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(255, 255, 255, 0.085)' : 'rgba(148, 163, 184, 0.05)';
      ctx.lineWidth = Math.max(0.75, radius * 0.012);
      ctx.beginPath();
      ctx.arc(0, 0, gr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotating glossy light sheen wedges across the grooves
    ctx.save();
    ctx.rotate(angle * 0.45);
    for (let k = 0; k < 2; k += 1) {
      const startA = k * Math.PI - 0.34;
      const endA = k * Math.PI + 0.34;
      const sheenGrad = ctx.createRadialGradient(0, 0, radius * 0.36, 0, 0, radius);
      sheenGrad.addColorStop(0, 'rgba(255,255,255,0)');
      sheenGrad.addColorStop(0.45, 'rgba(255,255,255,0.16)');
      sheenGrad.addColorStop(0.78, 'rgba(226,232,240,0.09)');
      sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheenGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius * 0.97, startA, endA);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Rotating vinyl track marker notch & center label so rotation is unmistakably clear!
    ctx.save();
    ctx.rotate(angle);

    // Subtle groove highlight dashes that spin at full 33 RPM speed
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(1, radius * 0.018);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, -0.35, 0.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.56, Math.PI - 0.3, Math.PI + 0.3);
    ctx.stroke();

    // Center record label
    const labelR = radius * 0.35;
    ctx.fillStyle = labelColor;
    ctx.beginPath();
    ctx.arc(0, 0, labelR, 0, Math.PI * 2);
    ctx.fill();

    // Cream inner ring & upper/lower stripe on label
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = Math.max(1.2, radius * 0.025);
    ctx.beginPath();
    ctx.arc(0, 0, labelR * 0.82, 0, Math.PI * 2);
    ctx.stroke();

    // Gold half-band + studio mark bars on rotating label
    ctx.fillStyle = 'rgba(254, 243, 199, 0.88)';
    ctx.fillRect(-labelR * 0.52, -labelR * 0.48, labelR * 1.04, labelR * 0.16);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.fillRect(-labelR * 0.42, labelR * 0.28, labelR * 0.84, labelR * 0.14);

    // Side indicator dot
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(labelR * 0.52, 0, Math.max(1.6, radius * 0.045), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Outer metallic bevel highlight
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
    ctx.lineWidth = Math.max(1, radius * 0.02);
    ctx.beginPath();
    ctx.arc(0, 0, radius - 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Spindle ring & center hole
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#070b14';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.055, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawCassetteTape(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cfg: EnvironmentEffectConfig,
    timeSec: number,
    audioPulse: number,
    baseOpacity: number,
    scalePx: number,
  ): void {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = baseOpacity;

    const minDim = Math.min(width, height);
    const pulseScale = 1 + audioPulse * 0.025 * cfg.intensity;
    const cw = Math.max(76, minDim * 0.33 * scalePx * pulseScale);
    const ch = cw * 0.64;
    const cx = width * ((cfg.positionX ?? 16) / 100);
    const cy = height * ((cfg.positionY ?? 76) / 100);
    const accentColor = cfg.titleColor || '#f59e0b';
    const reelAngle = timeSec * cfg.speed * 2.8;

    ctx.save();
    ctx.translate(cx, cy);

    // Outer cassette casing with shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = cw * 0.12;
    ctx.shadowOffsetY = ch * 0.06;
    const shellGrad = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
    shellGrad.addColorStop(0, '#273244');
    shellGrad.addColorStop(0.5, '#18202e');
    shellGrad.addColorStop(1, '#101622');
    ctx.fillStyle = shellGrad;
    drawRoundedRect(ctx, -cw / 2, -ch / 2, cw, ch, cw * 0.055);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = Math.max(1, cw * 0.012);
    drawRoundedRect(ctx, -cw / 2, -ch / 2, cw, ch, cw * 0.055);
    ctx.stroke();

    // Retro label sticker on upper half
    const pad = cw * 0.075;
    const labelW = cw - pad * 2;
    const labelH = ch * 0.56;
    const labelX = -labelW / 2;
    const labelY = -ch / 2 + ch * 0.095;
    ctx.fillStyle = '#f8fafc';
    drawRoundedRect(ctx, labelX, labelY, labelW, labelH, cw * 0.03);
    ctx.fill();

    // Accent stripe across top of sticker
    ctx.fillStyle = accentColor;
    drawRoundedRect(ctx, labelX, labelY, labelW, labelH * 0.28, cw * 0.025);
    ctx.fill();

    // Secondary accent stripe
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(labelX, labelY + labelH * 0.26, labelW, Math.max(1.5, ch * 0.025));

    // Side "A" badge & index lines
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 ${Math.max(7, Math.round(cw * 0.068))}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('A', labelX + cw * 0.04, labelY + labelH * 0.14);

    // Smoked translucent center tape window
    const winW = labelW * 0.78;
    const winH = labelH * 0.54;
    const winX = -winW / 2;
    const winY = labelY + labelH * 0.36;
    ctx.fillStyle = '#090d16';
    drawRoundedRect(ctx, winX, winY, winW, winH, winH * 0.28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = Math.max(1, cw * 0.009);
    ctx.stroke();

    // Clip inside tape window for spools & magnetic tape transfer
    ctx.save();
    drawRoundedRect(ctx, winX, winY, winW, winH, winH * 0.28);
    ctx.clip();

    const leftReelX = -winW * 0.28;
    const rightReelX = winW * 0.28;
    const reelY = winY + winH * 0.5;
    const hubR = winH * 0.28;

    // Gentle oscillation of tape pack radii (winding from left to right and looping)
    const windRatio = 0.5 + 0.35 * Math.sin(timeSec * cfg.speed * 0.35);
    const leftPackR = hubR * (1.32 + windRatio * 0.45);
    const rightPackR = hubR * (1.77 - windRatio * 0.45);

    // Animated magnetic tape ribbon threading between the two spools
    ctx.strokeStyle = '#6b3e26';
    ctx.lineWidth = Math.max(2, winH * 0.11);
    ctx.beginPath();
    ctx.moveTo(leftReelX, reelY + leftPackR * 0.85);
    ctx.lineTo(rightReelX, reelY + rightPackR * 0.85);
    ctx.stroke();

    // Moving sheen ticks on the magnetic tape ribbon so linear tape motion is clearly visible
    ctx.strokeStyle = '#b47449';
    ctx.lineWidth = Math.max(1.2, winH * 0.06);
    const tapeSpan = rightReelX - leftReelX;
    const tickOffset = ((timeSec * cfg.speed * 42) % 14);
    for (let tx = leftReelX + tickOffset; tx < rightReelX; tx += 14) {
      const frac = (tx - leftReelX) / Math.max(1, tapeSpan);
      const ty = reelY + (leftPackR * (1 - frac) + rightPackR * frac) * 0.85;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(Math.min(rightReelX, tx + 5), ty);
      ctx.stroke();
    }

    // Helper to draw one spinning spoked tape reel + brown magnetic spool
    const drawReel = (rx: number, packR: number, rot: number) => {
      ctx.save();
      ctx.translate(rx, reelY);
      ctx.rotate(rot);

      // Wound magnetic brown tape ring
      ctx.fillStyle = '#4a2818';
      ctx.beginPath();
      ctx.arc(0, 0, packR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7c472c';
      ctx.lineWidth = Math.max(1, cw * 0.008);
      ctx.beginPath();
      ctx.arc(0, 0, packR * 0.82, 0.2, 1.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, packR * 0.82, Math.PI + 0.2, Math.PI + 1.8);
      ctx.stroke();

      // White plastic hub ring
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, 0, hubR, 0, Math.PI * 2);
      ctx.fill();

      // Inner hollow core
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, hubR * 0.62, 0, Math.PI * 2);
      ctx.fill();

      // 6 clearly visible rotating drive teeth/spokes
      ctx.fillStyle = '#f8fafc';
      for (let s = 0; s < 6; s += 1) {
        const a = (s * Math.PI) / 3;
        ctx.save();
        ctx.rotate(a);
        ctx.fillRect(-hubR * 0.14, -hubR * 0.92, hubR * 0.28, hubR * 0.45);
        ctx.restore();
      }
      ctx.restore();
    };

    drawReel(leftReelX, leftPackR, -reelAngle);
    drawReel(rightReelX, rightPackR, -reelAngle * 1.06);

    // Center window measurement ticks
    ctx.fillStyle = 'rgba(226, 232, 240, 0.3)';
    for (let m = -2; m <= 2; m += 1) {
      ctx.fillRect(m * winW * 0.055 - 0.5, winY + winH * 0.14, 1.2, winH * 0.16);
    }
    ctx.restore();

    // Bottom trapezoid tape-head housing
    const trapTopW = cw * 0.58;
    const trapBotW = cw * 0.72;
    const trapH = ch * 0.22;
    const trapY = ch / 2 - trapH;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-trapTopW / 2, trapY);
    ctx.lineTo(trapTopW / 2, trapY);
    ctx.lineTo(trapBotW / 2, ch / 2);
    ctx.lineTo(-trapBotW / 2, ch / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = Math.max(0.8, cw * 0.009);
    ctx.stroke();

    // Moving dark magnetic ribbon strip visible across bottom head opening
    const headStripW = trapTopW * 0.72;
    const headStripY = trapY + trapH * 0.56;
    ctx.fillStyle = '#3b2113';
    ctx.fillRect(-headStripW / 2, headStripY - 1.5, headStripW, Math.max(2.5, ch * 0.04));
    ctx.fillStyle = '#a16207';
    const headTick = (timeSec * cfg.speed * 34) % 12;
    for (let hx = -headStripW / 2 + headTick; hx < headStripW / 2 - 4; hx += 12) {
      ctx.fillRect(hx, headStripY - 1, 4, Math.max(1.5, ch * 0.025));
    }

    // Two capstan holes in bottom trapezoid
    ctx.fillStyle = '#070b14';
    const holeR = Math.max(2, ch * 0.048);
    ctx.beginPath();
    ctx.arc(-trapTopW * 0.34, trapY + trapH * 0.55, holeR, 0, Math.PI * 2);
    ctx.arc(trapTopW * 0.34, trapY + trapH * 0.55, holeR, 0, Math.PI * 2);
    ctx.fill();

    // 4 Corner screws
    const screwR = Math.max(1.4, cw * 0.022);
    const sx = cw / 2 - cw * 0.055;
    const sy = ch / 2 - ch * 0.085;
    ctx.fillStyle = '#94a3b8';
    for (const [px, py] of [
      [-sx, -sy],
      [sx, -sy],
      [-sx, sy],
      [sx, sy],
    ]) {
      ctx.beginPath();
      ctx.arc(px, py, screwR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawDvdDisc(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cfg: EnvironmentEffectConfig,
    timeSec: number,
    audioPulse: number,
    baseOpacity: number,
    scalePx: number,
  ): void {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = baseOpacity;

    const minDim = Math.min(width, height);
    const pulseScale = 1 + audioPulse * 0.04 * cfg.intensity;
    const radius = Math.max(22, minDim * 0.14 * scalePx * pulseScale);
    const cx = width * ((cfg.positionX ?? 86) / 100);
    const cy = height * ((cfg.positionY ?? 27) / 100);
    const angle = timeSec * cfg.speed * 2.25;
    const holeR = radius * 0.18;

    ctx.save();
    ctx.translate(cx, cy);

    // Clip to annular disc ring so the center DVD hole stays genuinely transparent!
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2, false);
    ctx.arc(0, 0, holeR, 0, Math.PI * 2, true);
    ctx.clip('evenodd');

    // Metallic silver optical disc surface
    const metalGrad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, radius * 0.1, 0, 0, radius);
    metalGrad.addColorStop(0, '#f8fafc');
    metalGrad.addColorStop(0.35, '#cbd5e1');
    metalGrad.addColorStop(0.7, '#94a3b8');
    metalGrad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = metalGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Rotating iridescent holographic rainbow diffraction rays
    ctx.save();
    ctx.rotate(angle);
    const rainbowBands = [
      { a: 0.0, span: 0.42, color: 'rgba(56, 189, 248, 0.42)' },
      { a: 0.36, span: 0.38, color: 'rgba(168, 85, 247, 0.38)' },
      { a: 0.7, span: 0.34, color: 'rgba(244, 114, 182, 0.38)' },
      { a: 1.0, span: 0.32, color: 'rgba(250, 204, 21, 0.34)' },
      { a: 1.3, span: 0.36, color: 'rgba(52, 211, 153, 0.36)' },
      { a: Math.PI, span: 0.44, color: 'rgba(56, 189, 248, 0.44)' },
      { a: Math.PI + 0.38, span: 0.38, color: 'rgba(192, 132, 252, 0.4)' },
      { a: Math.PI + 0.72, span: 0.34, color: 'rgba(244, 114, 182, 0.38)' },
      { a: Math.PI + 1.05, span: 0.32, color: 'rgba(253, 224, 71, 0.32)' },
      { a: Math.PI + 1.35, span: 0.36, color: 'rgba(74, 222, 128, 0.36)' },
    ];
    for (const band of rainbowBands) {
      ctx.fillStyle = band.color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, band.a, band.a + band.span);
      ctx.closePath();
      ctx.fill();
    }

    // Bright specular optical reflection flash wedges
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, -0.18, 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, Math.PI - 0.18, Math.PI + 0.18);
    ctx.closePath();
    ctx.fill();

    // Subtle spinning data-track arcs & DVD label mark so rotation is unmistakably clear
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = Math.max(1, radius * 0.02);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.78, 0.5, 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.62, Math.PI + 0.5, Math.PI + 1.4);
    ctx.stroke();

    // Rotating hub notch ticks around inner clamping ring
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    for (let n = 0; n < 4; n += 1) {
      const na = (n * Math.PI) / 2;
      ctx.save();
      ctx.rotate(na);
      ctx.fillRect(-radius * 0.03, -radius * 0.33, radius * 0.06, radius * 0.08);
      ctx.restore();
    }
    ctx.restore();

    // Inner clear polycarbonate clamping hub band
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = Math.max(1.2, radius * 0.03);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.36, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore(); // end annular clip

    // Crisp outer rim & inner hole edges
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = Math.max(1.2, radius * 0.024);
    ctx.beginPath();
    ctx.arc(0, 0, radius - 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = Math.max(1.2, radius * 0.024);
    ctx.beginPath();
    ctx.arc(0, 0, holeR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawAudioWave(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cfg: EnvironmentEffectConfig,
    timeSec: number,
    audioPulse: number,
    baseOpacity: number,
    scalePx: number,
    timeDomain?: Uint8Array | null,
  ): void {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const sampleCount = Math.max(28, Math.min(96, Math.round(cfg.amount)));
    const samples = computeAudioWaveSamples(
      sampleCount,
      timeSec,
      cfg.speed,
      cfg.intensity,
      audioPulse,
      timeDomain,
    );

    const waveW = width * 0.84;
    const startX = width * ((cfg.positionX ?? 50) / 100) - waveW / 2;
    const baseY = height * ((cfg.positionY ?? 85) / 100);
    const maxAmp = Math.max(14, height * 0.11 * scalePx);
    const primaryColor = cfg.titleColor || '#38bdf8';

    // Subtle translucent area fill beneath primary wave
    ctx.save();
    ctx.globalAlpha = baseOpacity * 0.24;
    const fillGrad = ctx.createLinearGradient(0, baseY - maxAmp, 0, baseY + maxAmp);
    fillGrad.addColorStop(0, primaryColor);
    fillGrad.addColorStop(0.5, 'rgba(168, 85, 247, 0.35)');
    fillGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.moveTo(startX, baseY);
    for (let i = 0; i < samples.length; i += 1) {
      const x = startX + (i / (samples.length - 1)) * waveW;
      const y = baseY - samples[i] * maxAmp;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(startX + waveW, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Secondary harmonic ribbon (magenta/violet offset)
    ctx.save();
    ctx.globalAlpha = baseOpacity * 0.6;
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = Math.max(1.5, 2.2 * scalePx);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const x = startX + (i / (samples.length - 1)) * waveW;
      const mirrorSample = -samples[samples.length - 1 - i] * 0.72;
      const y = baseY - mirrorSample * maxAmp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // Primary glowing audio wave ribbon
    ctx.save();
    ctx.globalAlpha = baseOpacity;
    ctx.strokeStyle = primaryColor;
    ctx.shadowColor = primaryColor;
    ctx.shadowBlur = Math.max(6, 12 * scalePx);
    ctx.lineWidth = Math.max(2.2, 3.2 * scalePx);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const x = startX + (i / (samples.length - 1)) * waveW;
      const y = baseY - samples[i] * maxAmp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Crisp bright inner core line
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(1, 1.2 * scalePx);
    ctx.stroke();
    ctx.restore();
  }

  private drawAudioBars(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cfg: EnvironmentEffectConfig,
    timeSec: number,
    deltaSec: number,
    audioPulse: number,
    baseOpacity: number,
    scalePx: number,
    frequencyBins?: Uint8Array | null,
  ): void {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const barCount = Math.max(12, Math.min(48, Math.round(cfg.amount)));
    const levels = computeAudioBarLevels(
      barCount,
      timeSec,
      cfg.speed,
      cfg.intensity,
      audioPulse,
      frequencyBins,
    );

    // Update smooth peak-hold caps
    let peaks = this.barPeaks.get(cfg.id);
    if (!peaks || peaks.length !== barCount) {
      peaks = [...levels];
      this.barPeaks.set(cfg.id, peaks);
    } else {
      const decay = Math.max(0.01, deltaSec * 0.55);
      for (let i = 0; i < barCount; i += 1) {
        peaks[i] = levels[i] >= peaks[i] ? levels[i] : Math.max(levels[i], peaks[i] - decay);
      }
    }

    const totalW = width * 0.82;
    const startX = width * ((cfg.positionX ?? 50) / 100) - totalW / 2;
    const baseY = height * ((cfg.positionY ?? 94) / 100);
    const maxBarH = Math.max(24, height * 0.24 * scalePx);
    const slotW = totalW / barCount;
    const gap = Math.max(2, slotW * 0.24);
    const barW = Math.max(3, slotW - gap);
    const accent = cfg.titleColor || '#22c55e';

    const barGrad = ctx.createLinearGradient(0, baseY - maxBarH, 0, baseY);
    barGrad.addColorStop(0, '#f472b6');
    barGrad.addColorStop(0.35, '#a855f7');
    barGrad.addColorStop(0.7, '#38bdf8');
    barGrad.addColorStop(1, accent);

    ctx.save();
    for (let i = 0; i < barCount; i += 1) {
      const x = startX + i * slotW + gap / 2;
      const bh = Math.max(4, levels[i] * maxBarH);
      const by = baseY - bh;

      // Subtle glowing EQ bar
      ctx.globalAlpha = baseOpacity * 0.92;
      ctx.fillStyle = barGrad;
      drawRoundedRect(ctx, x, by, barW, bh, Math.min(4, barW * 0.35));
      ctx.fill();

      // Subtle downward reflection
      ctx.globalAlpha = baseOpacity * 0.22;
      ctx.fillStyle = accent;
      ctx.fillRect(x, baseY + 2, barW, Math.min(12, bh * 0.16));

      // Glowing peak-hold cap
      const peakY = baseY - peaks[i] * maxBarH - 4;
      ctx.globalAlpha = baseOpacity;
      ctx.fillStyle = '#f8fafc';
      drawRoundedRect(ctx, x, peakY, barW, Math.max(2.2, 2.8 * scalePx), 1.5);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTopTitle(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cfg: EnvironmentEffectConfig,
    baseOpacity: number,
    scalePx: number,
  ): void {
    const rawText = (cfg.titleText ?? 'TÍTULO DEL VIDEOCLIP').trim();
    if (!rawText) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = baseOpacity;

    const cx = width * ((cfg.positionX ?? 50) / 100);
    const cy = height * ((cfg.positionY ?? 9) / 100);
    const scaleRatio = width / 720;
    const fontSize = Math.max(13, Math.round(20 * scaleRatio * scalePx));
    const textColor = cfg.titleColor || '#f8fafc';

    ctx.save();
    ctx.font = `800 ${fontSize}px "Montserrat", "Inter", system-ui, sans-serif`;
    const maxTextW = width * 0.84;
    const measured = Math.min(maxTextW, ctx.measureText(rawText).width);
    const padX = Math.max(14, Math.round(20 * scaleRatio * scalePx));
    const padY = Math.max(6, Math.round(8 * scaleRatio * scalePx));
    const boxW = measured + padX * 2;
    const boxH = fontSize + padY * 2;

    // Translucent obsidian plaque behind top-center title
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.max(8, 16 * scaleRatio);
    ctx.shadowOffsetY = Math.max(2, 4 * scaleRatio);
    ctx.fillStyle = 'rgba(7, 11, 20, 0.72)';
    drawRoundedRect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, Math.max(6, 10 * scaleRatio));
    ctx.fill();
    ctx.restore();

    // Crisp subtle border & accent shimmer line on top edge
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.lineWidth = Math.max(1, 1.4 * scaleRatio);
    drawRoundedRect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, Math.max(6, 10 * scaleRatio));
    ctx.stroke();

    // Accent bar underneath title text
    const accentW = Math.min(boxW * 0.45, Math.max(32, measured * 0.42));
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cx - accentW / 2, cy + boxH / 2 - Math.max(2, 2.5 * scaleRatio), accentW, Math.max(2, 2.5 * scaleRatio));

    // Title text with clean legibility shadow
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = Math.max(3, 6 * scaleRatio);
    ctx.shadowOffsetY = Math.max(1, 2 * scaleRatio);
    ctx.fillText(rawText, cx, cy, maxTextW);

    ctx.restore();
  }
}
