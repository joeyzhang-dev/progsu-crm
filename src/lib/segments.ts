import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

export type SegmentType = "static" | "dynamic";

export interface FilterCondition {
  field: string;
  operator: string;
  value: string;
}

export interface FilterDefinition {
  match: "all" | "any";
  conditions: FilterCondition[];
}

export const FILTERABLE_FIELDS = [
  { value: "first_name", label: "First name", type: "text" },
  { value: "last_name", label: "Last name", type: "text" },
  { value: "email", label: "Email", type: "text" },
  { value: "phone", label: "Phone", type: "text" },
  { value: "organization", label: "Organization", type: "text" },
  { value: "role", label: "Role", type: "text" },
  { value: "source", label: "Source", type: "text" },
  { value: "email_subscribed", label: "Email subscribed", type: "boolean" },
  { value: "sms_subscribed", label: "SMS subscribed", type: "boolean" },
  { value: "tags", label: "Tag", type: "tag" },
] as const;

export const TEXT_OPERATORS = [
  { value: "contains", label: "contains" },
  { value: "equals", label: "equals" },
  { value: "starts_with", label: "starts with" },
  { value: "is_empty", label: "is empty" },
  { value: "is_not_empty", label: "is not empty" },
];

export const BOOLEAN_OPERATORS = [
  { value: "is_true", label: "is true" },
  { value: "is_false", label: "is false" },
];

export const TAG_OPERATORS = [
  { value: "has_tag", label: "has tag" },
  { value: "not_has_tag", label: "does not have tag" },
];

export function getOperatorsForField(field: string) {
  const fieldDef = FILTERABLE_FIELDS.find((f) => f.value === field);
  if (!fieldDef) return TEXT_OPERATORS;
  if (fieldDef.type === "boolean") return BOOLEAN_OPERATORS;
  if (fieldDef.type === "tag") return TAG_OPERATORS;
  return TEXT_OPERATORS;
}

function buildOrFilter(condition: FilterCondition): string | null {
  const { field, operator, value } = condition;

  switch (operator) {
    case "contains":
      return `${field}.ilike.%${value}%`;
    case "equals":
      return `${field}.eq.${value}`;
    case "starts_with":
      return `${field}.ilike.${value}%`;
    case "is_empty":
      return `${field}.is.null`;
    case "is_not_empty":
      return `${field}.not.is.null`;
    case "is_true":
      return `${field}.eq.true`;
    case "is_false":
      return `${field}.eq.false`;
    default:
      return null;
  }
}

export async function queryDynamicSegment(
  supabase: SupabaseClient<Database>,
  filterDef: FilterDefinition,
  options?: { count_only?: boolean; from?: number; to?: number }
) {
  const tagConditions = filterDef.conditions.filter(
    (c) => c.field === "tags"
  );
  const regularConditions = filterDef.conditions.filter(
    (c) => c.field !== "tags"
  );

  // Resolve tag conditions to contact IDs
  let tagContactIds: string[] | null = null;
  if (tagConditions.length > 0) {
    for (const tc of tagConditions) {
      const { data: rows } = await supabase
        .from("contact_tags")
        .select("contact_id")
        .eq("tag_id", tc.value);
      const ids = new Set((rows ?? []).map((r) => r.contact_id));

      if (tc.operator === "has_tag") {
        if (tagContactIds === null) {
          tagContactIds = Array.from(ids);
        } else if (filterDef.match === "all") {
          tagContactIds = tagContactIds.filter((id) => ids.has(id));
        } else {
          tagContactIds = [...new Set([...tagContactIds, ...Array.from(ids)])];
        }
      } else if (tc.operator === "not_has_tag") {
        // Get all contact IDs and exclude those with the tag
        const { data: allContacts } = await supabase
          .from("contacts")
          .select("id");
        const excluded = new Set(ids);
        const remaining = (allContacts ?? [])
          .map((c) => c.id)
          .filter((id) => !excluded.has(id));

        if (tagContactIds === null) {
          tagContactIds = remaining;
        } else if (filterDef.match === "all") {
          const remainingSet = new Set(remaining);
          tagContactIds = tagContactIds.filter((id) => remainingSet.has(id));
        } else {
          tagContactIds = [...new Set([...tagContactIds, ...remaining])];
        }
      }
    }
  }

  let query = options?.count_only
    ? supabase.from("contacts").select("id", { count: "exact", head: true })
    : supabase.from("contacts").select("*", { count: "exact" });

  // Apply tag filter
  if (tagContactIds !== null) {
    if (tagContactIds.length === 0) {
      // No contacts match tag conditions — return empty
      return { contacts: [], count: 0 };
    }
    query = query.in("id", tagContactIds);
  }

  // Apply regular conditions
  if (regularConditions.length > 0) {
    if (filterDef.match === "any") {
      const orParts = regularConditions
        .map(buildOrFilter)
        .filter(Boolean) as string[];
      if (orParts.length > 0) {
        query = query.or(orParts.join(","));
      }
    } else {
      for (const c of regularConditions) {
        switch (c.operator) {
          case "contains":
            query = query.ilike(c.field, `%${c.value}%`);
            break;
          case "equals":
            query = query.eq(c.field, c.value);
            break;
          case "starts_with":
            query = query.ilike(c.field, `${c.value}%`);
            break;
          case "is_empty":
            query = query.is(c.field, null);
            break;
          case "is_not_empty":
            query = query.not(c.field, "is", null);
            break;
          case "is_true":
            query = query.eq(c.field, true);
            break;
          case "is_false":
            query = query.eq(c.field, false);
            break;
        }
      }
    }
  }

  if (options?.from !== undefined && options?.to !== undefined) {
    query = query.range(options.from, options.to);
  }

  const { data, count, error } = await query;

  return { contacts: data ?? [], count: count ?? 0, error };
}
