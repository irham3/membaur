import { CaretDown, Check } from "@phosphor-icons/react";
import * as Select from "@radix-ui/react-select";

type Props = { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void };

export function Picker({ label, value, options, onChange }: Props) {
  return (
    <div className="field">
      <span>{label}</span>
      <Select.Root value={value} onValueChange={onChange}>
        <Select.Trigger className="picker" aria-label={label}>
          <Select.Value />
          <CaretDown weight="bold" aria-hidden />
        </Select.Trigger>
        <Select.Portal>
          <Select.Content className="menu" position="popper" sideOffset={6}>
            <Select.Viewport>
              {options.map((option) => (
                <Select.Item key={option.value} value={option.value} className="option">
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator><Check weight="bold" /></Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
