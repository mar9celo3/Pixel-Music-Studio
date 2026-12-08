import type { SubtitleStyle } from '../../types/style';
import { ColorInputControl, SliderControl, ToggleSwitch } from './StyleControlPrimitives';

interface OutlineShadowTabProps {
  style: SubtitleStyle;
  onChange: (patch: Partial<SubtitleStyle>) => void;
}

export function OutlineShadowTab({ style, onChange }: OutlineShadowTabProps) {
  return (
    <div className="space-y-4">
      {/* Outline Section */}
      <div className="space-y-2.5">
        <ToggleSwitch
          id="toggle-outline"
          label="Contorno"
          checked={style.outlineEnabled}
          onChange={(outlineEnabled) => onChange({ outlineEnabled })}
        />

        {style.outlineEnabled && (
          <div className="space-y-2.5 pl-1">
            <ColorInputControl
              id="outline-color"
              label="Color"
              value={style.outlineColor}
              onChange={(outlineColor) => onChange({ outlineColor })}
            />
            <SliderControl
              id="outline-width"
              label="Grosor"
              value={style.outlineWidth}
              min={0.5}
              max={8}
              step={0.5}
              unit="px"
              onChange={(outlineWidth) => onChange({ outlineWidth })}
            />
            <SliderControl
              id="outline-intensity"
              label="Intensidad"
              value={style.outlineIntensity}
              min={10}
              max={100}
              step={5}
              unit="%"
              onChange={(outlineIntensity) => onChange({ outlineIntensity })}
            />
          </div>
        )}
      </div>

      {/* Drop Shadow Section */}
      <div className="space-y-2.5 border-t border-[#1c283f] pt-3">
        <ToggleSwitch
          id="toggle-shadow"
          label="Sombra"
          checked={style.shadowEnabled}
          onChange={(shadowEnabled) => onChange({ shadowEnabled })}
        />

        {style.shadowEnabled && (
          <div className="space-y-2.5 pl-1">
            <ColorInputControl
              id="shadow-color"
              label="Color"
              value={style.shadowColor}
              onChange={(shadowColor) => onChange({ shadowColor })}
            />
            <div className="grid grid-cols-2 gap-3">
              <SliderControl
                id="shadow-offset-x"
                label="Desplaz. X"
                value={style.shadowOffsetX}
                min={-20}
                max={20}
                step={1}
                unit="px"
                onChange={(shadowOffsetX) => onChange({ shadowOffsetX })}
              />
              <SliderControl
                id="shadow-offset-y"
                label="Desplaz. Y"
                value={style.shadowOffsetY}
                min={-20}
                max={20}
                step={1}
                unit="px"
                onChange={(shadowOffsetY) => onChange({ shadowOffsetY })}
              />
            </div>
            <SliderControl
              id="shadow-blur"
              label="Desenfoque"
              value={style.shadowBlur}
              min={0}
              max={30}
              step={1}
              unit="px"
              onChange={(shadowBlur) => onChange({ shadowBlur })}
            />
            <SliderControl
              id="shadow-opacity"
              label="Opacidad"
              value={Math.round(style.shadowOpacity * 100)}
              min={5}
              max={100}
              step={5}
              unit="%"
              onChange={(pct) => onChange({ shadowOpacity: pct / 100 })}
            />
          </div>
        )}
      </div>

      {/* Glow (Brillo) Section */}
      <div className="space-y-2.5 border-t border-[#1c283f] pt-3">
        <ToggleSwitch
          id="toggle-glow"
          label="Brillo (Neón)"
          checked={style.glowEnabled}
          onChange={(glowEnabled) => onChange({ glowEnabled })}
        />

        {style.glowEnabled && (
          <div className="space-y-2.5 pl-1">
            <ColorInputControl
              id="glow-color"
              label="Color del brillo"
              value={style.glowColor}
              onChange={(glowColor) => onChange({ glowColor })}
            />
            <SliderControl
              id="glow-intensity"
              label="Intensidad"
              value={style.glowIntensity}
              min={10}
              max={100}
              step={5}
              unit="%"
              onChange={(glowIntensity) => onChange({ glowIntensity })}
            />
            <SliderControl
              id="glow-radius"
              label="Radio del brillo"
              value={style.glowRadius}
              min={2}
              max={36}
              step={1}
              unit="px"
              onChange={(glowRadius) => onChange({ glowRadius })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
