import { StatusPill } from "@/components/status-pill";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export function OptionSelect({
  value,
  onChange,
  options,
  placeholder = "请选择",
}: {
  value?: string | null;
  onChange: (value: string) => void;
  options: readonly string[];
  placeholder?: string;
}) {
  return (
    <Select value={value ?? options[0]} onValueChange={onChange}>
      <SelectTrigger className="h-10">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function BooleanSwitch({
  checked,
  onChange,
  label,
}: {
  checked?: boolean | null;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <Label className="flex min-h-10 items-center gap-3 rounded-md border border-input bg-background px-3 py-2 text-sm font-normal leading-5">
      <Switch checked={!!checked} onCheckedChange={onChange} />
      <span>{label}</span>
    </Label>
  );
}

export function YesNoPill({
  value,
  yes = "是",
  no = "否",
}: {
  value?: boolean | null;
  yes?: string;
  no?: string;
}) {
  return <StatusPill tone={value ? "success" : "muted"}>{value ? yes : no}</StatusPill>;
}

export function MutedDash({ value }: { value?: string | number | null }) {
  return value === null || value === undefined || value === "" ? (
    <span className="text-muted-foreground">-</span>
  ) : (
    <>{value}</>
  );
}
