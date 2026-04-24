import { createClient } from "@/lib/supabase/server";
import { queryDynamicSegment, type FilterDefinition } from "@/lib/segments";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const filterDef: FilterDefinition = await request.json();

  if (!filterDef.conditions || filterDef.conditions.length === 0) {
    return NextResponse.json({ count: 0 });
  }

  const { count, error } = await queryDynamicSegment(supabase, filterDef, {
    count_only: true,
  });

  if (error) {
    return NextResponse.json({ error: "Query failed" }, { status: 500 });
  }

  return NextResponse.json({ count });
}
