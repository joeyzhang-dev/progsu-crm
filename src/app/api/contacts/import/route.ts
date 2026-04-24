import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

interface CsvRow {
  first_name?: string;
  last_name?: string;
  name?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  organization?: string;
  role?: string;
  source?: string;
  notes?: string;
}

function parseCsv(text: string): CsvRow[] {
  const lines = text.split("\n").filter((line) => line.trim());
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const rows: CsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((header, idx) => {
      row[header] = values[idx]?.trim() ?? "";
    });
    rows.push(row as CsvRow);
  }

  return rows;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

function splitName(fullName: string): { first_name: string | null; last_name: string | null } {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 0) return { first_name: null, last_name: null };
  if (parts.length === 1) return { first_name: parts[0], last_name: null };
  return { first_name: parts[0], last_name: parts.slice(1).join(" ") };
}

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file") as File | null;

  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  const text = await file.text();
  const rows = parseCsv(text);

  if (rows.length === 0) {
    return NextResponse.json(
      { error: "CSV is empty or has no data rows" },
      { status: 400 }
    );
  }

  const errors: Array<{ row: number; message: string }> = [];
  const toInsert: Array<{
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    phone: string | null;
    organization: string | null;
    role: string | null;
    source: string | null;
    notes: string | null;
    created_by: string;
  }> = [];

  rows.forEach((row, idx) => {
    // Support "name" or "full_name" columns as fallback for split first/last
    let firstName = row.first_name || null;
    let lastName = row.last_name || null;

    if (!firstName && !lastName && (row.name || row.full_name)) {
      const split = splitName(row.name || row.full_name || "");
      firstName = split.first_name;
      lastName = split.last_name;
    }

    const email = row.email || null;

    // Must have at least a name or email
    if (!firstName && !lastName && !email) {
      errors.push({
        row: idx + 2,
        message: "Row has no name or email — skipped",
      });
      return;
    }

    toInsert.push({
      first_name: firstName,
      last_name: lastName,
      email,
      phone: row.phone || null,
      organization: row.organization || null,
      role: row.role || null,
      source: row.source || null,
      notes: row.notes || null,
      created_by: user.id,
    });
  });

  let imported = 0;

  if (toInsert.length > 0) {
    // Insert in batches of 500
    for (let i = 0; i < toInsert.length; i += 500) {
      const batch = toInsert.slice(i, i + 500);
      const { error, count } = await supabase
        .from("contacts")
        .upsert(batch, { onConflict: "email", ignoreDuplicates: true, count: "exact" });
      if (error) {
        errors.push({
          row: i + 2,
          message: `Batch insert failed: ${error.message}`,
        });
      } else {
        imported += count ?? batch.length;
      }
    }
  }

  return NextResponse.json({
    imported,
    skipped: toInsert.length - imported,
    errors,
    total: rows.length,
  });
}
