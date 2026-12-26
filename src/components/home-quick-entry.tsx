import { Link } from "@tanstack/react-router";
import {
  AlarmClock,
  CheckSquare,
  ChevronDown,
  FileText,
  MessageSquareText,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const entries = [
  { id: "todo", label: "新待办", to: "/todos", search: { new: 1 }, icon: CheckSquare },
  { id: "deadline", label: "新期限", to: "/deadlines", search: { new: 1 }, icon: AlarmClock },
  {
    id: "communication",
    label: "新沟通",
    to: "/communications",
    search: { new: 1 },
    icon: MessageSquareText,
  },
  { id: "document", label: "新材料", to: "/documents", search: { new: 1 }, icon: FileText },
] as const;

export function HomeQuickEntry() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button data-home-quick-entry-trigger>
          <Plus className="h-4 w-4" />
          快速登记
          <ChevronDown className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent data-home-quick-entry-menu align="end" className="w-48">
        {entries.map(({ id, label, to, search, icon: Icon }) => (
          <DropdownMenuItem key={id} asChild>
            <Link
              data-home-quick-entry-item={id}
              to={to}
              search={search}
              className="min-h-11 cursor-pointer"
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
