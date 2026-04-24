"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Database } from "@/lib/supabase/types";
import {
  FILTERABLE_FIELDS,
  getOperatorsForField,
  type FilterCondition,
  type FilterDefinition,
} from "@/lib/segments";

type Tag = Database["public"]["Tables"]["tags"]["Row"];

interface FilterBuilderProps {
  value: FilterDefinition;
  onChange: (fd: FilterDefinition) => void;
  allTags: Tag[];
}

function emptyCondition(): FilterCondition {
  return { field: "email", operator: "contains", value: "" };
}

export function FilterBuilder({ value, onChange, allTags }: FilterBuilderProps) {
  function setMatch(match: "all" | "any") {
    onChange({ ...value, match });
  }

  function updateCondition(index: number, updates: Partial<FilterCondition>) {
    const conditions = value.conditions.map((c, i) =>
      i === index ? { ...c, ...updates } : c
    );
    onChange({ ...value, conditions });
  }

  function addCondition() {
    onChange({
      ...value,
      conditions: [...value.conditions, emptyCondition()],
    });
  }

  function removeCondition(index: number) {
    onChange({
      ...value,
      conditions: value.conditions.filter((_, i) => i !== index),
    });
  }

  function handleFieldChange(index: number, field: string) {
    const operators = getOperatorsForField(field);
    updateCondition(index, {
      field,
      operator: operators[0].value,
      value: "",
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <span>Match</span>
        <select
          value={value.match}
          onChange={(e) => setMatch(e.target.value as "all" | "any")}
          className="rounded-md border bg-background px-2 py-1 text-sm"
        >
          <option value="all">all conditions</option>
          <option value="any">any condition</option>
        </select>
      </div>

      <div className="space-y-2">
        {value.conditions.map((condition, index) => {
          const operators = getOperatorsForField(condition.field);
          const fieldDef = FILTERABLE_FIELDS.find(
            (f) => f.value === condition.field
          );
          const needsValue =
            !["is_empty", "is_not_empty", "is_true", "is_false"].includes(
              condition.operator
            );
          const isTagField = fieldDef?.type === "tag";

          return (
            <div key={index} className="flex items-center gap-2">
              <select
                value={condition.field}
                onChange={(e) => handleFieldChange(index, e.target.value)}
                className="rounded-md border bg-background px-2 py-1.5 text-sm min-w-[140px]"
              >
                {FILTERABLE_FIELDS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>

              <select
                value={condition.operator}
                onChange={(e) =>
                  updateCondition(index, { operator: e.target.value, value: "" })
                }
                className="rounded-md border bg-background px-2 py-1.5 text-sm min-w-[120px]"
              >
                {operators.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>

              {needsValue &&
                (isTagField ? (
                  <select
                    value={condition.value}
                    onChange={(e) =>
                      updateCondition(index, { value: e.target.value })
                    }
                    className="rounded-md border bg-background px-2 py-1.5 text-sm flex-1"
                  >
                    <option value="">Select tag...</option>
                    {allTags.map((tag) => (
                      <option key={tag.id} value={tag.id}>
                        {tag.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    value={condition.value}
                    onChange={(e) =>
                      updateCondition(index, { value: e.target.value })
                    }
                    placeholder="Value..."
                    className="flex-1"
                  />
                ))}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeCondition(index)}
                className="text-destructive hover:text-destructive"
              >
                Remove
              </Button>
            </div>
          );
        })}
      </div>

      <Button type="button" variant="outline" size="sm" onClick={addCondition}>
        Add condition
      </Button>
    </div>
  );
}
