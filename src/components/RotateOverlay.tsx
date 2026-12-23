import { iconSprite } from "../game/sprites";
import { SpriteCanvas } from "./Pixel";
import { Button } from "./ui";

/**
 * Shown on phones held upright. `onForce` is offered where the browser can turn the screen itself,
 * which also helps when the phone's auto-rotate is switched off.
 */
export function RotateOverlay({ paused, onForce }: { paused: boolean; onForce?: () => void }) {
  return (
    <div className="rotate" role="alert">
      <div className="rotate-phone">
        <SpriteCanvas source={iconSprite("phone", "#dfe6f5")} scale={6} />
      </div>
      <h1>Rotate your phone to landscape</h1>
      <p>{paused ? "Your game is paused and waiting." : "X Y War is played sideways."}</p>
      {onForce && (
        <Button primary onClick={onForce}>
          ROTATE FOR ME
        </Button>
      )}
    </div>
  );
}
