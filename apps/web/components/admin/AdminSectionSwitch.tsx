"use client";

import { Button } from "@/components/ui/button";

export function AdminSectionSwitch<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="admin-section-switch" role="group" aria-label={label}>
      {options.map((option) => (
        <Button
          variant={value === option.value ? "secondary" : "ghost"}
          size="sm"
          key={option.value}
          aria-pressed={value === option.value}
          type="button"
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count === undefined ? null : <small>{option.count}</small>}
        </Button>
      ))}
    </div>
  );
}
