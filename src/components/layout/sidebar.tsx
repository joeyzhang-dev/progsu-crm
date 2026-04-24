"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: "\uD83C\uDFE0" },
  { href: "/contacts", label: "Contacts", icon: "\uD83D\uDC64" },
  { href: "/companies", label: "Companies", icon: "\uD83C\uDFE2" },
  { href: "/events", label: "Events", icon: "\uD83D\uDCC5" },
  { href: "/tags", label: "Tags", icon: "\uD83C\uDFF7\uFE0F" },
  { href: "/segments", label: "Segments", icon: "\uD83D\uDCCA" },
  { href: "/blasts", label: "Blasts", icon: "\uD83D\uDCE8" },
  { href: "/follow-ups", label: "Follow-ups", icon: "\uD83D\uDCCB" },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <aside className="flex h-full w-56 flex-col border-r bg-muted/30">
      <div className="flex h-14 items-center border-b px-4">
        <Link href="/dashboard" className="text-lg font-semibold">
          Contact Ops
        </Link>
      </div>
      <nav className="flex-1 space-y-1 p-2">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              pathname.startsWith(item.href)
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <span>{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="border-t p-2">
        <Button
          variant="ghost"
          className="w-full justify-start text-muted-foreground"
          onClick={handleSignOut}
        >
          Sign out
        </Button>
      </div>
    </aside>
  );
}
