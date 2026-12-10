'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  AgeUnit,
  ParameterInputType,
  PatientSex,
  ReferenceRangeRule,
  ReportTestItem,
  TestParameter,
} from '@/types/pathology';
import {
  computeValueFlag,
  isAbnormalFlag,
  recomputeCalculatedValues,
  resolveReferenceRange,
} from '@/lib/pathology/evaluator';
import { cn } from '@/lib/utils';

interface TestItemCardProps {
  item: ReportTestItem;
  patientSex: PatientSex;
  patientAge: number;
  ageUnit: AgeUnit;
  onRemoveTest: (itemId: string) => void;
  onValueChange: (itemId: string, paramKey: string, value: string) => void;
  onNotesChange: (itemId: string, notes: string) => void;
  onUpdateItem: (
    itemId: string,
    updater: (item: ReportTestItem) => ReportTestItem
  ) => void;
  onSaveAsLabTemplate?: (item: ReportTestItem) => Promise<void>;
}

function makeUniqueKey(label: string, existing: TestParameter[]): string {
  const base =
    label
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'field';
  const used = new Set(existing.map((p) => p.key));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

export function TestItemCard({
  item,
  patientSex,
  patientAge,
  ageUnit,
  onRemoveTest,
  onValueChange,
  onNotesChange,
  onUpdateItem,
  onSaveAsLabTemplate,
}: TestItemCardProps) {
  const [customizeMode, setCustomizeMode] = useState(false);
  const [editingParamId, setEditingParamId] = useState<string | null>(null);
  const [showAddField, setShowAddField] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);
  const [savedTpl, setSavedTpl] = useState(false);

  const [newField, setNewField] = useState<{
    name: string;
    inputType: ParameterInputType;
    unit: string;
    min: string;
    max: string;
    displayText: string;
    formula: string;
    optionsText: string;
  }>({
    name: '',
    inputType: 'numeric',
    unit: '',
    min: '',
    max: '',
    displayText: '',
    formula: '',
    optionsText: 'Negative, Positive',
  });

  const handleMoveParameter = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= item.parameters.length) return;
    onUpdateItem(item.id, (prev) => {
      const nextParams = [...prev.parameters];
      const [moved] = nextParams.splice(index, 1);
      nextParams.splice(target, 0, moved);
      return {
        ...prev,
        parameters: nextParams.map((p, idx) => ({ ...p, sortOrder: idx + 1 })),
      };
    });
  };

  const handleRemoveParameter = (param: TestParameter) => {
    onUpdateItem(item.id, (prev) => {
      const nextParams = prev.parameters
        .filter((p) => p.id !== param.id)
        .map((p, idx) => ({ ...p, sortOrder: idx + 1 }));
      const nextValues = { ...prev.values };
      delete nextValues[param.key];
      return {
        ...prev,
        parameters: nextParams,
        values: recomputeCalculatedValues(nextParams, nextValues),
      };
    });
    if (editingParamId === param.id) {
      setEditingParamId(null);
    }
  };

  const updateParamField = (
    paramId: string,
    updater: (param: TestParameter) => TestParameter
  ) => {
    onUpdateItem(item.id, (prev) => {
      const nextParams = prev.parameters.map((p) =>
        p.id === paramId ? updater(p) : p
      );
      return {
        ...prev,
        parameters: nextParams,
        values: recomputeCalculatedValues(nextParams, prev.values),
      };
    });
  };

  const updateActiveRangeRule = (
    param: TestParameter,
    patch: Partial<ReferenceRangeRule>
  ) => {
    const matched = resolveReferenceRange(
      param.referenceRanges,
      patientSex,
      patientAge,
      ageUnit
    );
    const matchIndex = matched
      ? param.referenceRanges.indexOf(matched)
      : -1;

    let nextRanges: ReferenceRangeRule[];
    if (matchIndex >= 0) {
      nextRanges = param.referenceRanges.map((rule, i) => {
        if (i !== matchIndex) return rule;
        const merged = { ...rule, ...patch };
        if (
          (patch.min !== undefined || patch.max !== undefined) &&
          patch.displayText === undefined
        ) {
          const prevAuto =
            rule.min !== undefined && rule.max !== undefined
              ? `${rule.min} - ${rule.max}`
              : '';
          if (
            (!rule.displayText || rule.displayText === prevAuto) &&
            merged.min !== undefined &&
            merged.max !== undefined
          ) {
            merged.displayText = `${merged.min} - ${merged.max}`;
          }
        }
        return merged;
      });
    } else {
      const min = patch.min;
      const max = patch.max;
      const autoText =
        min !== undefined && max !== undefined ? `${min} - ${max}` : '';
      nextRanges = [
        {
          sex: 'all',
          min,
          max,
          normalValues: patch.normalValues,
          displayText: patch.displayText ?? autoText,
        },
        ...param.referenceRanges,
      ];
    }

    updateParamField(param.id, (p) => ({
      ...p,
      referenceRanges: nextRanges,
    }));
  };

  const handleAddFieldSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newField.name.trim()) return;

    const minNum = newField.min !== '' ? Number(newField.min) : undefined;
    const maxNum = newField.max !== '' ? Number(newField.max) : undefined;
    const options =
      newField.inputType === 'select'
        ? newField.optionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    const autoDisplay =
      newField.displayText.trim() ||
      (minNum !== undefined && maxNum !== undefined
        ? `${minNum} - ${maxNum}`
        : options && options[0]
        ? options[0]
        : '');

    const created: TestParameter = {
      id: crypto.randomUUID(),
      key: makeUniqueKey(newField.name, item.parameters),
      name: newField.name.trim(),
      inputType: newField.inputType,
      unit: newField.unit.trim() || undefined,
      formula:
        newField.inputType === 'calculated'
          ? newField.formula.trim()
          : undefined,
      decimals: 2,
      options,
      referenceRanges:
        newField.inputType === 'section_header'
          ? []
          : [
              {
                sex: 'all',
                min: Number.isFinite(minNum) ? minNum : undefined,
                max: Number.isFinite(maxNum) ? maxNum : undefined,
                normalValues:
                  options && options.length > 0 ? [options[0]] : undefined,
                displayText: autoDisplay,
              },
            ],
      sortOrder: item.parameters.length + 1,
    };

    onUpdateItem(item.id, (prev) => {
      const nextParams = [...prev.parameters, created];
      return {
        ...prev,
        parameters: nextParams,
        values: recomputeCalculatedValues(nextParams, prev.values),
      };
    });

    setNewField({
      name: '',
      inputType: 'numeric',
      unit: '',
      min: '',
      max: '',
      displayText: '',
      formula: '',
      optionsText: 'Negative, Positive',
    });
    setShowAddField(false);
  };

  const handleSaveCatalog = async () => {
    if (!onSaveAsLabTemplate) return;
    setSavingTpl(true);
    setSavedTpl(false);
    try {
      await onSaveAsLabTemplate(item);
      setSavedTpl(true);
      setTimeout(() => setSavedTpl(false), 2500);
    } finally {
      setSavingTpl(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      {/* Test Card Header */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="min-w-0 flex-1">
          {customizeMode ? (
            <div className="grid gap-1.5 sm:grid-cols-2">
              <input
                type="text"
                value={item.testName}
                onChange={(e) =>
                  onUpdateItem(item.id, (p) => ({
                    ...p,
                    testName: e.target.value,
                  }))
                }
                placeholder="Test Name"
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold text-slate-900"
              />
              <input
                type="text"
                value={item.department}
                onChange={(e) =>
                  onUpdateItem(item.id, (p) => ({
                    ...p,
                    department: e.target.value,
                  }))
                }
                placeholder="Department"
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-700"
              />
            </div>
          ) : (
            <>
              <div className="text-sm font-bold text-slate-900">
                {item.testName}
              </div>
              <div className="text-xs text-slate-500">
                {item.department} • {item.sampleType}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowAddField((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Field
          </button>

          <button
            type="button"
            onClick={() => setCustomizeMode((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors',
              customizeMode
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            )}
            title="Edit fields, ranges, order, or remove fields"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {customizeMode ? 'Done Editing' : 'Edit Fields'}
          </button>

          {customizeMode && onSaveAsLabTemplate && (
            <button
              type="button"
              disabled={savingTpl}
              onClick={() => void handleSaveCatalog()}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
              title="Save these field & range edits as your lab's default for future reports"
            >
              {savedTpl ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Saved
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  {savingTpl ? 'Saving...' : 'Save to Catalog'}
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onRemoveTest(item.id)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            title="Remove test from report"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Parameters List */}
      <div className="space-y-3">
        {item.parameters.map((param, idx) => {
          const isEditingThis = editingParamId === param.id;
          const refRule = resolveReferenceRange(
            param.referenceRanges,
            patientSex,
            patientAge,
            ageUnit
          );

          const renderReorderDeleteControls = () => (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => handleMoveParameter(idx, -1)}
                className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                title="Move up"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={idx === item.parameters.length - 1}
                onClick={() => handleMoveParameter(idx, 1)}
                className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                title="Move down"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setEditingParamId(isEditingThis ? null : param.id)
                }
                className={cn(
                  'rounded border p-1',
                  isEditingThis
                    ? 'border-indigo-400 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                )}
                title="Edit field & range"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => handleRemoveParameter(param)}
                className="rounded border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                title="Remove field"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          );

          const renderInlineFieldEditor = () => {
            if (!isEditingThis) return null;
            return (
              <div className="mt-2 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-800">
                    Edit Field &amp; Reference Range
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingParamId(null)}
                    className="text-xs font-medium text-indigo-700 hover:underline"
                  >
                    Done
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="mb-0.5 block text-[10px] font-medium text-slate-600">
                      Field Name
                    </label>
                    <input
                      type="text"
                      value={param.name}
                      onChange={(e) =>
                        updateParamField(param.id, (p) => ({
                          ...p,
                          name: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="mb-0.5 block text-[10px] font-medium text-slate-600">
                      Type
                    </label>
                    <select
                      value={param.inputType}
                      onChange={(e) =>
                        updateParamField(param.id, (p) => ({
                          ...p,
                          inputType: e.target.value as ParameterInputType,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="numeric">Numeric</option>
                      <option value="select">Select List</option>
                      <option value="calculated">Calculated</option>
                      <option value="text">Short Text</option>
                      <option value="rich_text">Narrative</option>
                      <option value="section_header">Section Header</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-0.5 block text-[10px] font-medium text-slate-600">
                      Unit
                    </label>
                    <input
                      type="text"
                      value={param.unit ?? ''}
                      onChange={(e) =>
                        updateParamField(param.id, (p) => ({
                          ...p,
                          unit: e.target.value,
                        }))
                      }
                      placeholder="e.g. mg/dL"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    />
                  </div>
                </div>

                {param.inputType === 'calculated' && (
                  <div>
                    <label className="mb-0.5 block text-[10px] font-medium text-slate-600">
                      Formula (keys: {item.parameters.map((p) => p.key).join(', ')})
                    </label>
                    <input
                      type="text"
                      value={param.formula ?? ''}
                      onChange={(e) =>
                        updateParamField(param.id, (p) => ({
                          ...p,
                          formula: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs"
                    />
                  </div>
                )}

                {param.inputType === 'select' && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-0.5 block text-[10px] font-medium text-slate-600">
                        Options (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={(param.options ?? []).join(', ')}
                        onChange={(e) =>
                          updateParamField(param.id, (p) => ({
                            ...p,
                            options: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10px] font-medium text-slate-600">
                        Normal Values (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={(refRule?.normalValues ?? []).join(', ')}
                        onChange={(e) =>
                          updateActiveRangeRule(param, {
                            normalValues: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                  </div>
                )}

                {param.inputType !== 'section_header' && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(param.inputType === 'numeric' ||
                      param.inputType === 'calculated') && (
                      <>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-medium text-slate-600">
                            Min Normal
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={refRule?.min ?? ''}
                            onChange={(e) =>
                              updateActiveRangeRule(param, {
                                min:
                                  e.target.value === ''
                                    ? undefined
                                    : Number(e.target.value),
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-medium text-slate-600">
                            Max Normal
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={refRule?.max ?? ''}
                            onChange={(e) =>
                              updateActiveRangeRule(param, {
                                max:
                                  e.target.value === ''
                                    ? undefined
                                    : Number(e.target.value),
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                          />
                        </div>
                      </>
                    )}
                    <div
                      className={cn(
                        param.inputType === 'numeric' ||
                          param.inputType === 'calculated'
                          ? 'sm:col-span-1'
                          : 'sm:col-span-3'
                      )}
                    >
                      <label className="mb-0.5 block text-[10px] font-medium text-slate-600">
                        Reference Range Display Text
                      </label>
                      <input
                        type="text"
                        value={refRule?.displayText ?? ''}
                        onChange={(e) =>
                          updateActiveRangeRule(param, {
                            displayText: e.target.value,
                          })
                        }
                        placeholder="e.g. 13.0 - 17.0"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          };

          if (param.inputType === 'section_header') {
            return (
              <div key={param.id} className="pt-2">
                <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                  <span className="text-xs font-bold uppercase tracking-wide text-teal-800">
                    {param.name}
                  </span>
                  {customizeMode && renderReorderDeleteControls()}
                </div>
                {renderInlineFieldEditor()}
              </div>
            );
          }

          const currentVal = item.values[param.key] ?? '';
          const flag = computeValueFlag(
            param,
            currentVal,
            patientSex,
            patientAge,
            ageUnit
          );
          const abnormal = isAbnormalFlag(flag);

          return (
            <div key={param.id}>
              <div className="grid gap-1.5 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-5">
                  <div className="text-xs font-semibold text-slate-800">
                    {param.name}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingParamId(isEditingThis ? null : param.id)
                    }
                    className="group inline-flex items-center gap-1 text-left text-[11px] text-slate-400 hover:text-indigo-700"
                    title="Click to edit field or reference range"
                  >
                    <span>
                      Ref: {refRule?.displayText || '-'}{' '}
                      {param.unit ? `(${param.unit})` : ''}
                    </span>
                    <Pencil className="h-2.5 w-2.5 opacity-0 transition-opacity group-hover:opacity-100" />
                  </button>
                </div>

                <div className="sm:col-span-5">
                  {param.inputType === 'calculated' ? (
                    <input
                      type="text"
                      readOnly
                      value={currentVal}
                      placeholder="Auto-calculated"
                      className={cn(
                        'w-full rounded-lg border bg-slate-100 px-3 py-1.5 text-sm font-semibold',
                        abnormal
                          ? 'border-rose-300 text-rose-700'
                          : 'border-slate-200 text-slate-700'
                      )}
                    />
                  ) : param.inputType === 'select' ? (
                    <select
                      value={currentVal}
                      onChange={(e) =>
                        onValueChange(item.id, param.key, e.target.value)
                      }
                      className={cn(
                        'w-full rounded-lg border px-2.5 py-1.5 text-sm',
                        abnormal
                          ? 'border-rose-300 bg-rose-50 font-semibold text-rose-800'
                          : 'border-slate-300 bg-white'
                      )}
                    >
                      <option value="">Select...</option>
                      {(param.options ?? []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : param.inputType === 'rich_text' ? (
                    <textarea
                      rows={3}
                      value={currentVal}
                      placeholder={param.placeholder}
                      onChange={(e) =>
                        onValueChange(item.id, param.key, e.target.value)
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  ) : (
                    <input
                      type="text"
                      inputMode={
                        param.inputType === 'numeric' ? 'decimal' : 'text'
                      }
                      value={currentVal}
                      placeholder={param.placeholder || 'Enter value'}
                      onChange={(e) =>
                        onValueChange(item.id, param.key, e.target.value)
                      }
                      className={cn(
                        'w-full rounded-lg border px-3 py-1.5 text-sm',
                        abnormal
                          ? 'border-rose-400 bg-rose-50 font-bold text-rose-800'
                          : 'border-slate-300'
                      )}
                    />
                  )}
                </div>

                <div className="flex items-center justify-end gap-1.5 sm:col-span-2">
                  {customizeMode ? (
                    renderReorderDeleteControls()
                  ) : (
                    <>
                      {flag !== 'none' && flag !== 'normal' && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-800">
                          {flag.replace('_', ' ')}
                        </span>
                      )}
                      {flag === 'normal' && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Normal
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>

              {renderInlineFieldEditor()}
            </div>
          );
        })}

        {/* Add New Field Inline Drawer */}
        {showAddField && (
          <form
            onSubmit={handleAddFieldSubmit}
            className="space-y-2.5 rounded-xl border border-teal-200 bg-teal-50/50 p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-teal-900">
                Add New Field to {item.testName}
              </span>
              <button
                type="button"
                onClick={() => setShowAddField(false)}
                className="rounded p-0.5 text-slate-500 hover:bg-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid gap-2 sm:grid-cols-12">
              <input
                type="text"
                required
                placeholder="Field Name (e.g. Corrected Reticulocyte)"
                value={newField.name}
                onChange={(e) =>
                  setNewField((p) => ({ ...p, name: e.target.value }))
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-5"
              />
              <select
                value={newField.inputType}
                onChange={(e) =>
                  setNewField((p) => ({
                    ...p,
                    inputType: e.target.value as ParameterInputType,
                  }))
                }
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-4"
              >
                <option value="numeric">Numeric</option>
                <option value="select">Select List</option>
                <option value="calculated">Calculated</option>
                <option value="text">Short Text</option>
                <option value="rich_text">Narrative</option>
                <option value="section_header">Section Header</option>
              </select>
              <input
                type="text"
                placeholder="Unit (e.g. %)"
                value={newField.unit}
                onChange={(e) =>
                  setNewField((p) => ({ ...p, unit: e.target.value }))
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
              />
            </div>

            {newField.inputType === 'calculated' && (
              <input
                type="text"
                placeholder={`Formula (available keys: ${item.parameters.map((p) => p.key).join(', ')})`}
                value={newField.formula}
                onChange={(e) =>
                  setNewField((p) => ({ ...p, formula: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            )}

            {newField.inputType === 'select' && (
              <input
                type="text"
                placeholder="Comma-separated options, e.g. Negative, Positive"
                value={newField.optionsText}
                onChange={(e) =>
                  setNewField((p) => ({ ...p, optionsText: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            )}

            {newField.inputType !== 'section_header' && (
              <div className="grid gap-2 sm:grid-cols-3">
                {(newField.inputType === 'numeric' ||
                  newField.inputType === 'calculated') && (
                  <>
                    <input
                      type="number"
                      step="any"
                      placeholder="Min Normal"
                      value={newField.min}
                      onChange={(e) =>
                        setNewField((p) => ({ ...p, min: e.target.value }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="any"
                      placeholder="Max Normal"
                      value={newField.max}
                      onChange={(e) =>
                        setNewField((p) => ({ ...p, max: e.target.value }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </>
                )}
                <input
                  type="text"
                  placeholder="Ref. Range Display Text"
                  value={newField.displayText}
                  onChange={(e) =>
                    setNewField((p) => ({ ...p, displayText: e.target.value }))
                  }
                  className={cn(
                    'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs',
                    newField.inputType !== 'numeric' &&
                      newField.inputType !== 'calculated' &&
                      'sm:col-span-3'
                  )}
                />
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddField(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Add Field
              </button>
            </div>
          </form>
        )}

        <div className="pt-2">
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            Test Notes / Interpretation (Optional)
          </label>
          <input
            type="text"
            value={item.notes}
            onChange={(e) => onNotesChange(item.id, e.target.value)}
            placeholder="Optional comment shown below this test..."
            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
          />
        </div>
      </div>
    </div>
  );
}
