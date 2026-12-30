// From Uiverse.io by vinodjangid07 - https://uiverse.io/vinodjangid07/good-donkey-28
// MIT License, Copyright (c) vinodjangid07 (Vinod Jangid)

import { FormEvent, useState } from "react";

import "./MessageBoxInput.css";

interface MessageBoxInputProps {
  placeholder: string;
  onSubmit: (value: string) => void;
  value?: string;
  onChange?: (value: string) => void;
  hintTooltip?: string;
  tooltipText?: string;
  onInsertQuickToken?: () => void;
}

export function MessageBoxInput({
  placeholder,
  onSubmit,
  value: controlledValue,
  onChange: controlledOnChange,
  hintTooltip,
  tooltipText,
  onInsertQuickToken,
}: MessageBoxInputProps) {
  const [innerValue, setInnerValue] = useState("");
  const isControlled = controlledValue !== undefined;
  const value = isControlled ? controlledValue : innerValue;
  const tip = tooltipText ?? hintTooltip ?? "!P1 @Mốc ~45m #tag";

  const updateValue = (next: string) => {
    if (controlledOnChange) controlledOnChange(next);
    if (!isControlled) setInnerValue(next);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    updateValue("");
  };

  return (
    <form className="pf-msgbox" onSubmit={handleSubmit}>
      <div className="pf-msgbox-attach">
        <button
          type="button"
          className="pf-msgbox-attach-btn"
          aria-label={tip}
          onClick={() => {
            if (onInsertQuickToken) {
              onInsertQuickToken();
            } else {
              updateValue(value ? `${value} !P1 ~45m` : "Đóng tiền điện tháng này ~15m ");
            }
          }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 337 337" aria-hidden="true">
            <circle strokeWidth="20" fill="none" r="158.5" cy="168.5" cx="168.5" />
            <path strokeLinecap="round" strokeWidth="25" d="M167.759 79V259" />
            <path strokeLinecap="round" strokeWidth="25" d="M79 167.138H259" />
          </svg>
          <span className="pf-msgbox-tooltip">{tip}</span>
        </button>
      </div>

      <input
        required
        type="text"
        className="pf-msgbox-input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => updateValue(e.target.value)}
      />

      <button type="submit" className="pf-msgbox-send" aria-label="Send">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 664 663" aria-hidden="true">
          <path
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeWidth="33.67"
            fill="none"
            d="M646.293 331.888L17.7538 17.6187L155.245 331.888M646.293 331.888L17.753 646.157L155.245 331.888M646.293 331.888L318.735 330.228L155.245 331.888"
          />
        </svg>
      </button>
    </form>
  );
}
