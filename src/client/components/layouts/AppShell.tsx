import { Avatar } from "@client/components/ui/Avatar";
import { Button } from "@client/components/ui/primitives/button";
import { useMe } from "@client/hooks/queries";
import { useTheme } from "@client/hooks/useTheme";
import { authClient } from "@client/lib/auth-client";
import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "cnfast";
import { BarChart2, Menu, Moon, Shield, Sun, Users, X } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

type NavItem = {
  to: string;
  label: string;
  icon: ReactNode;
  requireRole?: "lead_mentor";
  disabled?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { to: "/reactions/emojis", label: "Leaderboard", icon: <BarChart2 className="size-4" /> },
  { to: "/members", label: "Members", icon: <Users className="size-4" /> },
  {
    to: "/admin",
    label: "Admin",
    icon: <Shield className="size-4" />,
    requireRole: "lead_mentor",
  },
  {
    to: "/attendance",
    label: "Attendance",
    icon: (
      <svg
        className="size-4"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <rect x="2" y="3" width="12" height="11" rx="1.5" />
        <path d="M5 1v4M11 1v4M2 7h12" />
      </svg>
    ),
    disabled: true,
  },
];

type SidebarNavProps = {
  role: string | undefined;
  onNavigate?: () => void;
};

function SidebarNav({ role, onNavigate }: SidebarNavProps) {
  const location = useLocation();

  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        if (item.requireRole && role !== item.requireRole) {
          return null;
        }

        const isActive =
          item.to === "/reactions/emojis"
            ? location.pathname.startsWith("/reactions")
            : location.pathname.startsWith(item.to);

        if (item.disabled) {
          return (
            <span
              key={item.label}
              className="rounded-base flex cursor-not-allowed items-center gap-3 px-3 py-2 text-sm opacity-40"
            >
              {item.icon}
              <span>{item.label}</span>
              <span className="ml-auto text-xs opacity-60">soon</span>
            </span>
          );
        }

        return (
          <Link
            key={item.label}
            to={item.to}
            onClick={onNavigate}
            className={cn(
              "rounded-base relative flex items-center gap-3 px-3 py-2 text-sm transition-colors",
              isActive
                ? "bg-surface-2 text-foreground font-medium"
                : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
            )}
          >
            {isActive && (
              <span
                className="absolute top-1/2 left-0 h-4 w-1 -translate-y-1/2 rounded-r"
                style={{ backgroundColor: "var(--node)" }}
              />
            )}
            {item.icon}
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  const { data: me } = useMe();
  const { theme, toggle } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);

  async function handleSignOut() {
    await authClient.signOut();
    window.location.href = "/login";
  }

  function closeDrawer() {
    setDrawerOpen(false);
  }

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside
        data-mood="calm"
        className="bg-surface border-hairline hidden w-56 shrink-0 flex-col border-r md:flex"
      >
        <div className="flex h-full flex-col p-3">
          {/* Logo / wordmark */}
          <Link to="/reactions/emojis" className="mb-6 flex items-center gap-2 px-1 pt-1">
            <span
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold"
              style={{ backgroundColor: "var(--node)", color: "var(--brand-ink)" }}
            >
              ◉
            </span>
            <span className="font-heading text-brand-text text-base font-bold tracking-tight">
              Catalyst
            </span>
          </Link>

          <SidebarNav role={me?.role} />

          <div className="mt-auto flex flex-col gap-2">
            {/* Theme toggle */}
            <Button
              variant="neutral"
              size="sm"
              onClick={toggle}
              className="w-full justify-start gap-2"
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </Button>

            {/* User chip */}
            {me ? (
              <div className="bg-surface-2 rounded-base flex items-center gap-2 p-2">
                <Avatar url={me.avatarUrl} name={me.displayName} size={28} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{me.displayName}</p>
                  <p className="text-muted-foreground truncate text-xs">{me.role}</p>
                </div>
                <button
                  onClick={handleSignOut}
                  className="text-muted-foreground hover:text-foreground shrink-0 text-xs transition-colors"
                  title="Sign out"
                >
                  ↪
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      {/* Mobile header */}
      <div className="flex flex-1 flex-col">
        <header className="bg-surface border-hairline flex items-center justify-between border-b px-4 py-3 md:hidden">
          <Link to="/reactions/emojis" className="flex items-center gap-2">
            <span
              className="flex size-6 items-center justify-center rounded-full text-xs font-bold"
              style={{ backgroundColor: "var(--node)", color: "var(--brand-ink)" }}
            >
              ◉
            </span>
            <span className="font-heading text-brand-text font-bold">Catalyst</span>
          </Link>
          <button
            onClick={() => setDrawerOpen(true)}
            className="text-foreground rounded-base p-1"
            aria-label="Open navigation"
          >
            <Menu className="size-5" />
          </button>
        </header>

        {/* Main content area — calm mood by default; loud subtrees override */}
        <main data-mood="calm" className="flex-1">
          {children}
        </main>
      </div>

      {/* Mobile drawer overlay */}
      {drawerOpen && (
        <>
          <div className="bg-overlay fixed inset-0 z-40" onClick={closeDrawer} />
          <div
            data-mood="calm"
            className="bg-surface shadow-shadow fixed top-0 left-0 z-50 flex h-full w-64 flex-col p-4"
          >
            <div className="mb-6 flex items-center justify-between">
              <Link
                to="/reactions/emojis"
                onClick={closeDrawer}
                className="flex items-center gap-2"
              >
                <span
                  className="flex size-7 items-center justify-center rounded-full text-xs font-bold"
                  style={{ backgroundColor: "var(--node)", color: "var(--brand-ink)" }}
                >
                  ◉
                </span>
                <span className="font-heading text-brand-text font-bold">Catalyst</span>
              </Link>
              <button
                onClick={closeDrawer}
                className="text-muted-foreground hover:text-foreground rounded p-1"
                aria-label="Close navigation"
              >
                <X className="size-4" />
              </button>
            </div>

            <SidebarNav role={me?.role} onNavigate={closeDrawer} />

            <div className="mt-auto flex flex-col gap-2">
              <Button
                variant="neutral"
                size="sm"
                onClick={toggle}
                className="w-full justify-start gap-2"
              >
                {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                {theme === "dark" ? "Light mode" : "Dark mode"}
              </Button>

              {me ? (
                <div className="bg-surface-2 rounded-base flex items-center gap-2 p-2">
                  <Avatar url={me.avatarUrl} name={me.displayName} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{me.displayName}</p>
                    <p className="text-muted-foreground truncate text-xs">{me.role}</p>
                  </div>
                  <button
                    onClick={handleSignOut}
                    className="text-muted-foreground hover:text-foreground text-xs transition-colors"
                    title="Sign out"
                  >
                    ↪
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
