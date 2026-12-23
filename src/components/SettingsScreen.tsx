import type { Settings } from "../lib/save";
import { Button, Screen, Toggle, VolumeRow } from "./ui";

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onEditControls: () => void;
  onClose: () => void;
}

/** Music and effects, shared with the pause menu. */
export function AudioRows({ settings, onChange }: Pick<Props, "settings" | "onChange">) {
  return (
    <>
      <VolumeRow label="Music" on={settings.music} volume={settings.musicVolume} onToggle={(music) => onChange({ music })} onVolume={(musicVolume) => onChange({ musicVolume })} />
      <VolumeRow label="Effects" on={settings.sfx} volume={settings.sfxVolume} onToggle={(sfx) => onChange({ sfx })} onVolume={(sfxVolume) => onChange({ sfxVolume })} />
    </>
  );
}

export function SettingsScreen({ settings, onChange, onEditControls, onClose }: Props) {
  return (
    <Screen
      className="settings"
      title="SETTINGS"
      onBack={onClose}
      footer={
        <Button primary icon="check" className="is-full" onClick={onClose}>
          CLOSE
        </Button>
      }
    >
      <div className="columns">
        <section className="group">
          <h2>AUDIO</h2>
          <AudioRows settings={settings} onChange={onChange} />
          <h2>DISPLAY</h2>
          <Toggle label="Stage Rivals" note="One Piece challengers in every stage" on={settings.rivals} onChange={(rivals) => onChange({ rivals })} />
          <Toggle label="Low-end mode" note="Fewer effects, higher frame rate" on={settings.lowFx} onChange={(lowFx) => onChange({ lowFx })} />
          <Toggle label="Show FPS" on={settings.showFps} onChange={(showFps) => onChange({ showFps })} />
        </section>
        <section className="group">
          <h2>TOUCH CONTROLS</h2>
          <Button icon="pad" className="is-full edit-btn" onClick={onEditControls}>
            EDIT CONTROLS
          </Button>
          <p className="group-note">Move, resize and fade every on-screen control, or pick a preset.</p>
          <h2>PROGRESS</h2>
          <Toggle label="Unlock all" note="Every stage and starting weapon" on={settings.unlockAll} onChange={(unlockAll) => onChange({ unlockAll })} />
        </section>
      </div>
    </Screen>
  );
}
