// From Uiverse.io by zanina-yassine - https://uiverse.io/zanina-yassine/afraid-eel-50
// MIT License, Copyright (c) zanina-yassine (Yassine Zanina)

import { useId } from "react";

import "./IosSwitch.css";

interface IosSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
}

export function IosSwitch({ checked, onChange, ariaLabel }: IosSwitchProps) {
  const id = useId();
  return (
    <span className="pf-ios-container">
      <input
        id={id}
        type="checkbox"
        className="pf-ios-checkbox"
        checked={checked}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.checked)}
      />
      <label className="pf-ios-switch" htmlFor={id}>
        <span className="pf-ios-slider" />
      </label>
    </span>
  );
}
