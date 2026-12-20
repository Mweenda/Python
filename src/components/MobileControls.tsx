import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { CameraPreset, Direction } from '../game/types';

interface MobileControlsProps {
  cameraPreset: CameraPreset;
  onDirection: (direction: Direction) => void;
}

const DIRECTION_BUTTONS = [
  { direction: 'UP', label: 'Move up', icon: ArrowUp, position: 'mobile-touch-up' },
  { direction: 'LEFT', label: 'Move left', icon: ArrowLeft, position: 'mobile-touch-left' },
  { direction: 'DOWN', label: 'Move down', icon: ArrowDown, position: 'mobile-touch-down' },
  { direction: 'RIGHT', label: 'Move right', icon: ArrowRight, position: 'mobile-touch-right' },
] as const;

export function MobileControls({ cameraPreset, onDirection }: MobileControlsProps) {
  const directions =
    cameraPreset === 'chase'
      ? DIRECTION_BUTTONS.filter(
          (button) => button.direction === 'LEFT' || button.direction === 'RIGHT',
        )
      : DIRECTION_BUTTONS;

  return (
    <div
      role="group"
      aria-label={cameraPreset === 'chase' ? 'Touch steering controls' : 'Touch movement controls'}
      className={`mobile-touch-controls ${
        cameraPreset === 'chase' ? 'mobile-touch-controls--relative' : ''
      }`}
    >
      {directions.map(({ direction, icon: Icon, label, position }) => (
        <button
          key={direction}
          type="button"
          aria-label={cameraPreset === 'chase' ? label.replace('Move', 'Turn') : label}
          title={cameraPreset === 'chase' ? label.replace('Move', 'Turn') : label}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            event.preventDefault();
            onDirection(direction);
          }}
          onClick={(event) => {
            // Keyboard and assistive technology activation has no pointer event.
            if (event.detail === 0) onDirection(direction);
          }}
          className={`mobile-touch-button ${position}`}
        >
          <Icon className="h-6 w-6" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
