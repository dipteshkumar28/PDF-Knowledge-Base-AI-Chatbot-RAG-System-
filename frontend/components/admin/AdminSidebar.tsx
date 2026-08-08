"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FileStack, LogOut, MessageCircle, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { getUser } from "@/lib/api";
import type { AuthUser } from "@/lib/types";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

const links = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/documents", label: "Knowledge Base", icon: FileStack },
];

export function AdminSidebar({ onLogout }: { onLogout: () => void }) {
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    setUser(getUser());
  }, []);

  return (
    <aside className="flex h-screen w-60 shrink-0 flex-col justify-between border-r border-white/5 bg-ink-950 px-4 py-6">
      <div>
        <div className="mb-8 px-2">
          <p className="font-display text-lg font-semibold text-paper-50">Archivist</p>
          <p className="text-xs uppercase tracking-[0.2em] text-amber-600">Admin Panel</p>
        </div>
        <nav className="space-y-1">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-paper-100/70 transition-colors hover:bg-white/5 hover:text-paper-50",
                pathname === href && "bg-white/10 text-paper-50"
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
          <Link
            href="/chat"
            target="_blank"
            className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-paper-100/70 transition-colors hover:bg-white/5 hover:text-paper-50"
          >
            <MessageCircle className="h-4 w-4" />
            View public chat
          </Link>
        </nav>
      </div>

      {user ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-paper-100/80 transition-colors hover:bg-white/5 hover:text-paper-50">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500/20 text-xs font-semibold text-amber-500">
                  {user?.email?.[0].toUpperCase() }
              </span>
              <span className="flex-1 truncate text-left">{user?.email}</span>
              <ChevronUp className="h-3.5 w-3.5 text-paper-100/40" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56">
            <DropdownMenuItem onClick={onLogout}>
              <LogOut className="h-4 w-4" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <button
          onClick={onLogout}
          className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-paper-100/60 transition-colors hover:bg-white/5 hover:text-paper-50"
        >
          <LogOut className="h-4 w-4" />
          Log out
        </button>
      )}
    </aside>
  );
}
