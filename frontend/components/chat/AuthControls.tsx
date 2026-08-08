"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LayoutDashboard, LogOut, ShieldCheck } from "lucide-react";
import { getToken, getUser, clearToken } from "@/lib/api";
import type { AuthUser } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

export function AuthControls() {
  const router = useRouter();
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setUserState(getToken() ? getUser() : null);
    setChecked(true);
  }, []);

  function handleLogout() {
    clearToken();
    setUserState(null);
    router.push("/chat");
  }

  // Avoid a flash of the wrong state before we've read localStorage.
  if (!checked) return <div className="h-9 w-24" />;

  if (!user) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link href="/admin/login">
          <ShieldCheck className="h-4 w-4" />
          Admin Login
        </Link>
      </Button>
    );
  }

  

  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" asChild>
        <Link href="/admin/dashboard">
          <LayoutDashboard className="h-4 w-4" />
          Dashboard
        </Link>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-ink-900 transition-colors hover:bg-ink-900/5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-500/15 text-xs font-semibold text-teal-700">
              {user.name.charAt(0).toUpperCase()}
            </span>
            {user.name}
            <ChevronDown className="h-3.5 w-3.5 text-ink-700/50" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
