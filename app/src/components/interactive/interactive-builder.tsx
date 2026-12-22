"use client";

import { useState } from "react";
import { Plus, Trash2 } from "@/components/icons";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { slugify } from "@/components/flows/shared";
import { INTERACTIVE_LIMITS } from "@/lib/whatsapp/meta-api";
import {
  validateInteractivePayload,
  type InteractiveButtonsPayload,
  type InteractiveListPayload,
  type InteractiveMessagePayload,
} from "@/lib/whatsapp/interactive";
import { InteractivePreview } from "./interactive-preview";

// ------------------------------------------------------------
// Blank payload factories — used to seed a fresh builder and to
// switch kind without losing the shared body/header/footer.
// ------------------------------------------------------------

/**
 * Generate an id that doesn't collide with any already in use. A plain
 * count-based id (`btn_${length+1}`) regenerates an existing id after a
 * middle item is removed, which then trips the duplicate-id validator and
 * silently blocks sending. Increment past any taken id instead.
 */
function nextId(existing: string[], prefix: string): string {
  const taken = new Set(existing);
  let n = existing.length + 1;
  while (taken.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export function blankButtonsPayload(): InteractiveButtonsPayload {
  return {
    kind: "buttons",
    body: "",
    buttons: [{ id: "btn_1", title: "" }],
  };
}

export function blankListPayload(): InteractiveListPayload {
  return {
    kind: "list",
    body: "",
    button_label: "Menu",
    sections: [{ title: "", rows: [{ id: "row_1", title: "" }] }],
  };
}

interface InteractiveBuilderProps {
  value: InteractiveMessagePayload;
  onChange: (payload: InteractiveMessagePayload) => void;
  /** Show the live WhatsApp-style preview beside the form. Default true. */
  showPreview?: boolean;
}

/**
 * Controlled builder for a WhatsApp interactive message (reply buttons
 * or list). Enforces Meta's char limits inline (maxLength + counters)
 * and surfaces a single validation error via `validateInteractivePayload`
 * — the same check the server runs before sending. Shared by the inbox
 * composer, the automation Send node, and the quick-replies manager.
 */
export function InteractiveBuilder({
  value,
  onChange,
  showPreview = true,
}: InteractiveBuilderProps) {
  const [advanced, setAdvanced] = useState(false);
  const validation = validateInteractivePayload(value);

  const setField = (patch: Partial<InteractiveMessagePayload>) =>
    onChange({ ...value, ...patch } as InteractiveMessagePayload);

  const switchKind = (kind: "buttons" | "list") => {
    if (kind === value.kind) return;
    const shared = {
      body: value.body,
      header: value.header,
      footer: value.footer,
    };
    onChange(
      kind === "buttons"
        ? { ...blankButtonsPayload(), ...shared }
        : { ...blankListPayload(), ...shared },
    );
  };

  return (
    <div className="flex flex-col gap-4 md:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {/* Kind toggle */}
        <div className="flex gap-2">
          <KindButton
            active={value.kind === "buttons"}
            label="Reply buttons"
            onClick={() => switchKind("buttons")}
          />
          <KindButton
            active={value.kind === "list"}
            label="List"
            onClick={() => switchKind("list")}
          />
        </div>

        <Field
          label="Body"
          counter={`${value.body.length}/${INTERACTIVE_LIMITS.bodyMaxLength}`}
        >
          <Textarea
            aria-label="What the customer reads above the options"
            value={value.body}
            maxLength={INTERACTIVE_LIMITS.bodyMaxLength}
            onChange={(e) => setField({ body: e.target.value })}
            placeholder="What the customer reads above the options"
            className="min-h-20"
          />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field
            label="Header (optional)"
            counter={`${(value.header ?? "").length}/${INTERACTIVE_LIMITS.headerTextMaxLength}`}
          >
            <Input
              value={value.header ?? ""}
              maxLength={INTERACTIVE_LIMITS.headerTextMaxLength}
              onChange={(e) => setField({ header: e.target.value })}
            />
          </Field>
          <Field
            label="Footer (optional)"
            counter={`${(value.footer ?? "").length}/${INTERACTIVE_LIMITS.footerMaxLength}`}
          >
            <Input
              value={value.footer ?? ""}
              maxLength={INTERACTIVE_LIMITS.footerMaxLength}
              onChange={(e) => setField({ footer: e.target.value })}
            />
          </Field>
        </div>

        {value.kind === "buttons" ? (
          <ButtonsEditor
            value={value}
            onChange={onChange}
            advanced={advanced}
          />
        ) : (
          <ListEditor value={value} onChange={onChange} advanced={advanced} />
        )}

        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={advanced}
            onChange={(e) => setAdvanced(e.target.checked)}
            className="size-4 accent-primary"
          />
          Show reply IDs (advanced)
        </label>

        {!validation.ok && (
          <p className="text-xs text-red-400">{validation.error}</p>
        )}
      </div>

      {showPreview && (
        <div className="flex shrink-0 flex-col gap-1.5 md:w-[280px]">
          <span className="text-xs font-medium text-muted-foreground">
            Preview
          </span>
          <div className="rounded-lg bg-muted p-3">
            <InteractivePreview payload={value} />
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// Buttons editor
// ------------------------------------------------------------

function ButtonsEditor({
  value,
  onChange,
  advanced,
}: {
  value: InteractiveButtonsPayload;
  onChange: (p: InteractiveMessagePayload) => void;
  advanced: boolean;
}) {
  const buttons = value.buttons;
  const update = (
    idx: number,
    patch: Partial<InteractiveButtonsPayload["buttons"][number]>,
  ) =>
    onChange({
      ...value,
      buttons: buttons.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    });
  const add = () =>
    onChange({
      ...value,
      buttons: [
        ...buttons,
        {
          id: nextId(
            buttons.map((b) => b.id),
            "btn_",
          ),
          title: "",
        },
      ],
    });
  const remove = (idx: number) =>
    onChange({ ...value, buttons: buttons.filter((_, i) => i !== idx) });

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium">
        Buttons ({buttons.length}/{INTERACTIVE_LIMITS.maxButtons})
      </label>
      <div className="flex flex-col gap-2">
        {buttons.map((b, i) => (
          <div
            key={i}
            className="flex items-center gap-2 rounded-xl bg-muted p-3"
          >
            {advanced && (
              <Input
                aria-label="id"
                value={b.id}
                onChange={(e) =>
                  update(i, { id: slugify(e.target.value, `btn_${i + 1}`) })
                }
                placeholder="id"
                className="w-28 tabular-nums text-xs"
              />
            )}
            <Input
              aria-label="Button label"
              value={b.title}
              maxLength={INTERACTIVE_LIMITS.buttonTitleMaxLength}
              onChange={(e) => update(i, { title: e.target.value })}
              placeholder="Button label"
              className="flex-1"
            />
            <span className="w-10 shrink-0 text-right text-xs text-muted-foreground">
              {b.title.length}/{INTERACTIVE_LIMITS.buttonTitleMaxLength}
            </span>
            {buttons.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="Remove button"
                onClick={() => remove(i)}
                className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        ))}
      </div>
      {buttons.length < INTERACTIVE_LIMITS.maxButtons && (
        <Button variant="ghost" size="sm" onClick={add} className="mt-2">
          <Plus className="size-4" />
          Add button
        </Button>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// List editor
// ------------------------------------------------------------

function ListEditor({
  value,
  onChange,
  advanced,
}: {
  value: InteractiveListPayload;
  onChange: (p: InteractiveMessagePayload) => void;
  advanced: boolean;
}) {
  const sections = value.sections;
  const totalRows = sections.reduce((n, s) => n + s.rows.length, 0);
  const allRowIds = () => sections.flatMap((s) => s.rows.map((r) => r.id));

  const updateSection = (
    sIdx: number,
    patch: Partial<InteractiveListPayload["sections"][number]>,
  ) =>
    onChange({
      ...value,
      sections: sections.map((s, i) => (i === sIdx ? { ...s, ...patch } : s)),
    });
  const updateRow = (
    sIdx: number,
    rIdx: number,
    patch: Partial<InteractiveListPayload["sections"][number]["rows"][number]>,
  ) =>
    onChange({
      ...value,
      sections: sections.map((s, i) =>
        i === sIdx
          ? {
              ...s,
              rows: s.rows.map((r, j) => (j === rIdx ? { ...r, ...patch } : r)),
            }
          : s,
      ),
    });
  const addRow = (sIdx: number) =>
    onChange({
      ...value,
      sections: sections.map((s, i) =>
        i === sIdx
          ? {
              ...s,
              rows: [...s.rows, { id: nextId(allRowIds(), "row_"), title: "" }],
            }
          : s,
      ),
    });
  const removeRow = (sIdx: number, rIdx: number) =>
    onChange({
      ...value,
      sections: sections.map((s, i) =>
        i === sIdx ? { ...s, rows: s.rows.filter((_, j) => j !== rIdx) } : s,
      ),
    });
  const addSection = () =>
    onChange({
      ...value,
      sections: [
        ...sections,
        { title: "", rows: [{ id: nextId(allRowIds(), "row_"), title: "" }] },
      ],
    });
  const removeSection = (sIdx: number) =>
    onChange({ ...value, sections: sections.filter((_, i) => i !== sIdx) });

  return (
    <div className="flex flex-col gap-3">
      <Field
        label="List button label"
        counter={`${value.button_label.length}/${INTERACTIVE_LIMITS.buttonTitleMaxLength}`}
      >
        <Input
          value={value.button_label}
          maxLength={INTERACTIVE_LIMITS.buttonTitleMaxLength}
          onChange={(e) => onChange({ ...value, button_label: e.target.value })}
        />
      </Field>

      <label className="block text-sm font-medium">
        Rows ({totalRows}/{INTERACTIVE_LIMITS.maxListRowsTotal})
      </label>

      {sections.map((section, sIdx) => (
        <div key={sIdx} className="rounded-xl bg-muted p-3">
          <div className="mb-2 flex items-center gap-2">
            <Input
              aria-label="Section title (optional)"
              value={section.title ?? ""}
              onChange={(e) => updateSection(sIdx, { title: e.target.value })}
              placeholder="Section title (optional)"
              className="flex-1 text-xs"
            />
            {sections.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="Remove section"
                onClick={() => removeSection(sIdx)}
                className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {section.rows.map((row, rIdx) => (
              <div key={rIdx} className="rounded-lg bg-card p-3">
                <div className="flex items-center gap-2">
                  {advanced && (
                    <Input
                      aria-label="id"
                      value={row.id}
                      onChange={(e) =>
                        updateRow(sIdx, rIdx, {
                          id: slugify(e.target.value, `row_${rIdx + 1}`),
                        })
                      }
                      placeholder="id"
                      className="w-24 tabular-nums text-xs"
                    />
                  )}
                  <Input
                    aria-label="Row title"
                    value={row.title}
                    maxLength={INTERACTIVE_LIMITS.listRowTitleMaxLength}
                    onChange={(e) =>
                      updateRow(sIdx, rIdx, { title: e.target.value })
                    }
                    placeholder="Row title"
                    className="flex-1"
                  />
                  <span className="w-10 shrink-0 text-right text-xs text-muted-foreground">
                    {row.title.length}/
                    {INTERACTIVE_LIMITS.listRowTitleMaxLength}
                  </span>
                  {totalRows > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Remove row"
                      onClick={() => removeRow(sIdx, rIdx)}
                      className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
                <Input
                  aria-label="Description (optional)"
                  value={row.description ?? ""}
                  maxLength={INTERACTIVE_LIMITS.listRowDescriptionMaxLength}
                  onChange={(e) =>
                    updateRow(sIdx, rIdx, { description: e.target.value })
                  }
                  placeholder="Description (optional)"
                  className="mt-2 text-xs"
                />
              </div>
            ))}
          </div>
          {totalRows < INTERACTIVE_LIMITS.maxListRowsTotal && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => addRow(sIdx)}
              className="mt-2"
            >
              <Plus className="size-4" />
              Add row
            </Button>
          )}
        </div>
      ))}

      {sections.length < INTERACTIVE_LIMITS.maxListSections &&
        totalRows < INTERACTIVE_LIMITS.maxListRowsTotal && (
          <Button variant="ghost" size="sm" onClick={addSection}>
            <Plus className="size-4" />
            Add section
          </Button>
        )}
    </div>
  );
}

// ------------------------------------------------------------
// Small presentational helpers
// ------------------------------------------------------------

function KindButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-10 flex-1 rounded-lg px-3 text-sm font-medium transition-colors duration-150",
        active
          ? "bg-primary-soft text-primary ring-1 ring-primary"
          : "bg-muted text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}

function Field({
  label,
  counter,
  children,
}: {
  label: string;
  counter?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label className="text-sm font-medium">{label}</label>
        {counter && (
          <span className="text-xs text-muted-foreground">{counter}</span>
        )}
      </div>
      {children}
    </div>
  );
}
