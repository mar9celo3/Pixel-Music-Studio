import { memo, useMemo } from 'react';
import { computeAnimationFrame } from '../../services/subtitleAnimationEngine';
import { computeKaraokeState } from '../../services/karaokeEngine';
import {
  parseSubtitleMarkup,
  sliceSegmentsForTypewriter,
} from '../../services/subtitleMarkupParser';
import {
  buildSubtitleBackgroundStyle,
  buildSubtitleTextShadow,
  hexToRgba,
} from '../../services/subtitleStyleService';
import type { SubtitleStyle } from '../../types/style';
import type { SubtitleBlock } from '../../types/subtitle';

interface SubtitleStageOverlayProps {
  block: SubtitleBlock;
  style: SubtitleStyle;
  currentTimeMs: number;
  /** Optional synthetic elapsed ms when previewing an animation from the sidebar */
  previewElapsedMs: number | null;
  stageWidthPx: number;
  isDragging: boolean;
  onPointerDownDrag: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMoveDrag: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUpDrag: (event: React.PointerEvent<HTMLDivElement>) => void;
}

/**
 * Memoized visual subtitle renderer with:
 * - Relative percentage X/Y positioning + free pointer drag
 * - Safe inline SRT <font color=...>...</font> segment rendering
 * - Deterministic audio-time synchronized animations (entrance, exit, continuous)
 * - 3 Karaoke highlight modes (line, word-by-word, progressive sweep)
 * - Outline, drop shadow, glow, and background modes (including 16-bit pixel box)
 */
export const SubtitleStageOverlay = memo(function SubtitleStageOverlay({
  block,
  style,
  currentTimeMs,
  previewElapsedMs,
  stageWidthPx,
  isDragging,
  onPointerDownDrag,
  onPointerMoveDrag,
  onPointerUpDrag,
}: SubtitleStageOverlayProps) {
  const blockDurationMs = useMemo(() => {
    if (Number.isFinite(block.startMs) && Number.isFinite(block.endMs) && block.endMs > block.startMs) {
      return block.endMs - block.startMs;
    }
    return 2500;
  }, [block.startMs, block.endMs]);

  const effectiveElapsedMs =
    previewElapsedMs !== null
      ? previewElapsedMs
      : Math.max(0, currentTimeMs - (Number.isFinite(block.startMs) ? block.startMs : 0));

  const effectiveTimeMsForKaraoke =
    previewElapsedMs !== null
      ? (Number.isFinite(block.startMs) ? block.startMs : 0) + previewElapsedMs
      : currentTimeMs;

  const animFrame = useMemo(
    () => computeAnimationFrame(style, effectiveElapsedMs, blockDurationMs),
    [style, effectiveElapsedMs, blockDurationMs],
  );

  const karaoke = useMemo(
    () => computeKaraokeState(block, style, effectiveTimeMsForKaraoke),
    [block, style, effectiveTimeMsForKaraoke],
  );

  const parsedSegments = useMemo(() => parseSubtitleMarkup(block.text), [block.text]);
  const visiblePlainText = useMemo(
    () => parsedSegments.map((seg) => seg.text).join(''),
    [parsedSegments],
  );

  // Proportional font sizing relative to a 720px reference stage width so 16:9, 9:16, and 1:1 scale naturally
  const scaleRatio = stageWidthPx > 0 ? Math.max(0.45, Math.min(1.45, stageWidthPx / 720)) : 1;
  const computedFontSizePx = Math.max(11, Math.round(style.fontSize * scaleRatio * 10) / 10);

  const textShadowCss = useMemo(
    () => buildSubtitleTextShadow(style, animFrame.glowMultiplier),
    [style, animFrame.glowMultiplier],
  );

  const backgroundCss = useMemo(() => buildSubtitleBackgroundStyle(style), [style]);

  const finalOpacity = Math.max(0, Math.min(1, style.fontOpacity * animFrame.opacity));
  const resolvedWeight = style.bold ? Math.max(700, style.fontWeight) : style.fontWeight;

  const displayedSegments = useMemo(
    () =>
      style.entranceAnimation === 'typewriter'
        ? sliceSegmentsForTypewriter(parsedSegments, animFrame.visibleCharRatio)
        : parsedSegments,
    [parsedSegments, style.entranceAnimation, animFrame.visibleCharRatio],
  );

  const baseTypographyStyle: React.CSSProperties = {
    fontFamily: style.fontFamily,
    fontSize: `${computedFontSizePx}px`,
    fontWeight: resolvedWeight,
    fontStyle: style.italic ? 'italic' : 'normal',
    textTransform: style.textTransform,
    letterSpacing: `${style.letterSpacing}px`,
    lineHeight: style.lineHeight,
    textAlign: style.alignment,
  };

  const renderStyledSegments = (segments: typeof parsedSegments, fallbackColor: string) =>
    segments.map((seg, idx) => (
      <span
        key={idx}
        data-inline-color={seg.color ?? undefined}
        style={{
          color: seg.color ?? fallbackColor,
        }}
      >
        {seg.text}
      </span>
    ));

  const renderContent = () => {
    const defaultTextColor = hexToRgba(style.fontColor, 1);

    if (!karaoke.enabled || style.entranceAnimation === 'typewriter') {
      return (
        <p
          style={{
            ...baseTypographyStyle,
            color: defaultTextColor,
            textShadow: textShadowCss,
          }}
          className="whitespace-pre-line break-words"
        >
          {renderStyledSegments(displayedSegments, defaultTextColor)}
        </p>
      );
    }

    if (karaoke.mode === 'line') {
      const highlightActive = karaoke.overallProgressPct > 0;
      return (
        <p
          style={{
            ...baseTypographyStyle,
            color: highlightActive ? style.karaokeHighlightColor : style.karaokeBaseColor,
            textShadow: textShadowCss,
            transition: style.karaokeTransition === 'smooth' ? 'color 180ms ease-out' : 'none',
          }}
          className="whitespace-pre-line break-words"
        >
          {highlightActive
            ? visiblePlainText
            : renderStyledSegments(parsedSegments, style.karaokeBaseColor)}
        </p>
      );
    }

    if (karaoke.mode === 'word') {
      return (
        <div style={baseTypographyStyle} className="break-words">
          {karaoke.lines.map((line, lineIdx) => (
            <div key={lineIdx} className="block">
              {line.words.map((word, wIdx) => {
                const pct = Math.round(word.progress * 100);
                const dir = style.karaokeDirection === 'rtl' ? 'to left' : 'to right';
                const wordBaseColor = word.inlineColor ?? style.karaokeBaseColor;
                const useGradient = style.karaokeTransition === 'smooth' && pct > 0 && pct < 100;
                const solidColor =
                  pct >= 100 || (style.karaokeTransition === 'instant' && pct > 0)
                    ? style.karaokeHighlightColor
                    : wordBaseColor;

                return (
                  <span
                    key={`${word.wordIndex}-${wIdx}`}
                    data-karaoke-word={word.wordIndex}
                    data-karaoke-progress={pct}
                    data-inline-color={word.inlineColor ?? undefined}
                    className="relative inline-block"
                    style={{ marginRight: wIdx < line.words.length - 1 ? '0.32em' : 0 }}
                  >
                    {/* Backing outline & shadow layer */}
                    <span
                      aria-hidden={useGradient ? 'true' : undefined}
                      style={{
                        color: useGradient ? wordBaseColor : solidColor,
                        textShadow: textShadowCss,
                      }}
                    >
                      {word.text}
                    </span>

                    {/* Smooth horizontal fill layer for active word */}
                    {useGradient && (
                      <span
                        className="pointer-events-none absolute inset-0"
                        style={{
                          backgroundImage: `linear-gradient(${dir}, ${style.karaokeHighlightColor} ${pct}%, ${wordBaseColor} ${pct}%)`,
                          WebkitBackgroundClip: 'text',
                          backgroundClip: 'text',
                          WebkitTextFillColor: 'transparent',
                        }}
                      >
                        {word.text}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      );
    }

    // Mode 3: Progressive horizontal sweep across the entire visible subtitle text
    const pct = karaoke.overallProgressPct;
    const dir = style.karaokeDirection === 'rtl' ? 'to left' : 'to right';

    return (
      <div
        style={baseTypographyStyle}
        data-karaoke-progressive={pct}
        className="relative whitespace-pre-line break-words"
      >
        {/* Backing layer preserves crisp outline + drop shadow + glow + inline colors */}
        <span
          aria-hidden="true"
          style={{
            color: style.karaokeBaseColor,
            textShadow: textShadowCss,
          }}
        >
          {renderStyledSegments(parsedSegments, style.karaokeBaseColor)}
        </span>

        {/* Foreground progressive color sweep */}
        <span
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(${dir}, ${style.karaokeHighlightColor} ${pct}%, transparent ${pct}%)`,
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          {visiblePlainText}
        </span>
      </div>
    );
  };

  const totalScale = Math.max(0.25, style.scale * animFrame.scale);
  const anchorX = Math.max(0, Math.min(100, style.positionX));
  const anchorY = Math.max(0, Math.min(100, style.positionY));

  return (
    <div
      data-testid="active-stage-subtitle"
      data-pos-x={style.positionX}
      data-pos-y={style.positionY}
      data-karaoke-mode={style.karaokeMode}
      onPointerDown={onPointerDownDrag}
      onPointerMove={onPointerMoveDrag}
      onPointerUp={onPointerUpDrag}
      onPointerCancel={onPointerUpDrag}
      title="Arrastra para mover el subtítulo libremente en el escenario"
      style={{
        left: `${style.positionX}%`,
        top: `${style.positionY}%`,
        width: backgroundCss.width === 'fit-content' ? undefined : backgroundCss.width,
        maxWidth: style.safeMarginEnabled ? '84%' : '94%',
        opacity: finalOpacity,
        filter: animFrame.filter,
        transformOrigin: `${anchorX}% ${anchorY}%`,
        transform: `translate(-${anchorX}%, -${anchorY}%) translate3d(${animFrame.translateX}px, ${animFrame.translateY}px, 0) scale(${totalScale})`,
        backgroundColor: backgroundCss.backgroundColor,
        borderRadius: backgroundCss.borderRadius,
        padding: backgroundCss.padding,
        border: backgroundCss.border,
        boxShadow: backgroundCss.boxShadow,
        touchAction: 'none',
      }}
      className={`absolute z-20 select-none ${
        isDragging
          ? 'cursor-grabbing outline-1 outline-dashed outline-[#38bdf8]'
          : 'cursor-grab hover:outline-1 hover:outline-dashed hover:outline-[#38bdf8]/60'
      }`}
    >
      {renderContent()}
    </div>
  );
});
