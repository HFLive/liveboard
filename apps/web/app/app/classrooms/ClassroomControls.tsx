"use client";

import type { ComponentProps, ReactNode } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { ClassroomSummary } from "@liveboard/shared";

export function ClassroomSearch(props: ComponentProps<typeof Input>) {
  return (
    <label className="classroom-search">
      <Search aria-hidden="true" />
      <Input aria-label={props.placeholder} {...props} className="tw:pl-8" />
    </label>
  );
}

export function ClassroomSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  roleTag,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  roleTag?: ClassroomSummary["role"];
}) {
  return (
    <Select
      items={options}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      value={value}
    >
      <SelectTrigger aria-label={label} data-role-tag={roleTag}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ClassroomRoleBadge({
  role,
}: {
  role: ClassroomSummary["role"];
}) {
  return (
    <Badge data-role-tag={role} variant="outline">
      {role === "teacher" ? "教师" : role === "student" ? "学生" : "管理员"}
    </Badge>
  );
}

export function ClassroomDialog({
  children,
  className,
  onClose,
  busy = false,
}: {
  children: ReactNode;
  className?: string;
  onClose: () => void;
  busy?: boolean;
}) {
  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className={className} showCloseButton={false}>
        {children}
      </DialogContent>
    </Dialog>
  );
}
