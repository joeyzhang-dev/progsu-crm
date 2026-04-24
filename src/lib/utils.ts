import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function displayName(
  contact: { first_name: string | null; last_name: string | null; email: string | null }
): string {
  const parts = [contact.first_name, contact.last_name].filter(Boolean);
  if (parts.length > 0) return parts.join(" ");
  return contact.email ?? "(unnamed)";
}

export function relativeDate(dateStr: string): { label: string; overdue: boolean } {
  const target = new Date(dateStr);
  const now = new Date();
  const diffMs = target.getTime() - now.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < -1) return { label: `${Math.abs(diffDays)}d overdue`, overdue: true };
  if (diffDays === -1) return { label: "yesterday", overdue: true };
  if (diffDays === 0) return { label: "today", overdue: false };
  if (diffDays === 1) return { label: "tomorrow", overdue: false };
  if (diffDays <= 7) return { label: `in ${diffDays} days`, overdue: false };
  if (diffDays <= 30) return { label: `in ${Math.round(diffDays / 7)}w`, overdue: false };
  return { label: target.toLocaleDateString(), overdue: false };
}

export function formatStatus(status: string): string {
  return status
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
