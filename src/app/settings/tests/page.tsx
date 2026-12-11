'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  FlaskConical,
  Lock,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { CardsGridSkeleton } from '@/components/ui/Skeleton';
import { canUserEditLabCatalog } from '@/lib/pathology/permissions';
import {
  loadTestTemplates,
  saveTemplateOfflineFirst,
} from '@/lib/offline/sync';
import {
  ParameterInputType,
  ReferenceRangeRule,
  TestParameter,
  TestTemplate,
} from '@/types/pathology';
import { cn } from '@/lib/utils';

function formatRangeSummary(ranges: ReferenceRangeRule[]): string {
  if (!ranges || ranges.length === 0) return '—';
  return ranges
    .map((r) => {
      const prefix = r.sex !== 'all' ? `${r.sex}: ` : '';
      if (r.displayText) return `${prefix}${r.displayText}`;
      if (r.min !== undefined || r.max !== undefined) {
        return `${prefix}${r.min ?? ''} - ${r.max ?? ''}`;
      }
      return '';
    })
    .filter(Boolean)
    .join(' | ') || '—';
}

export default function TestCatalogPage() {
  const { lab, profile } = useAppContext();
  const [templates, setTemplates] = useState<TestTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [editing, setEditing] = useState<TestTemplate | null>(null);
  const [savedMsg, setSavedMsg] = useState('');
  const [openDepartments, setOpenDepartments] = useState<
    Record<string, boolean>
  >({});
  const [openTestIds, setOpenTestIds] = useState<Record<string, boolean>>({});

  const canEditCatalog = canUserEditLabCatalog(profile);

  useEffect(() => {
    let active = true;
    setLoadingTemplates(true);
    void loadTestTemplates(lab?.id ?? null).then((list) => {
      if (!active) return;
      setTemplates(list);
      if (list.length > 0) {
        const firstDept = list[0].department;
        setOpenDepartments((prev) =>
          Object.keys(prev).length === 0 ? { [firstDept]: true } : prev
        );
      }
      setLoadingTemplates(false);
    });
    return () => {
      active = false;
    };
  }, [lab?.id]);

  const groupedDepartments = useMemo(() => {
    const map = new Map<string, TestTemplate[]>();
    for (const tpl of templates) {
      const dept = tpl.department || 'General';
      if (!map.has(dept)) map.set(dept, []);
      map.get(dept)!.push(tpl);
    }
    return Array.from(map.entries()).map(([department, items]) => ({
      department,
      items,
    }));
  }, [templates]);

  const toggleDepartment = (dept: string) => {
    setOpenDepartments((prev) => ({ ...prev, [dept]: !prev[dept] }));
  };

  const toggleTestAccordion = (id: string) => {
    setOpenTestIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const startNewTest = () => {
    if (!canEditCatalog) return;
    setEditing({
      id: crypto.randomUUID(),
      labId: lab?.id ?? 'demo-lab-001',
      department: 'Biochemistry',
      name: '',
      code: '',
      sampleType: 'Serum',
      method: '',
      price: 200,
      notesTemplate: '',
      isActive: true,
      parameters: [
        {
          id: crypto.randomUUID(),
          key: 'param_1',
          name: '',
          inputType: 'numeric',
          unit: '',
          decimals: 1,
          referenceRanges: [{ sex: 'all', min: 0, max: 10, displayText: '0 - 10' }],
          sortOrder: 1,
        },
      ],
    });
  };

  const startCustomize = (tpl: TestTemplate) => {
    if (!canEditCatalog) return;
    // If editing a global master test, create a lab-scoped override copy
    if (tpl.labId === null) {
      setEditing({
        ...tpl,
        id: crypto.randomUUID(),
        labId: lab?.id ?? 'demo-lab-001',
        sourceMasterId: tpl.id,
        parameters: tpl.parameters.map((p) => ({
          ...p,
          referenceRanges: p.referenceRanges.map((r) => ({ ...r })),
        })),
      });
    } else {
      setEditing(structuredClone(tpl));
    }
  };

  const addParameterRow = () => {
    if (!editing) return;
    const idx = editing.parameters.length + 1;
    const nextParam: TestParameter = {
      id: crypto.randomUUID(),
      key: `param_${idx}`,
      name: '',
      inputType: 'numeric',
      unit: '',
      decimals: 1,
      referenceRanges: [{ sex: 'all', displayText: '' }],
      sortOrder: idx,
    };
    setEditing({ ...editing, parameters: [...editing.parameters, nextParam] });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !canEditCatalog) return;
    await saveTemplateOfflineFirst(editing);
    const updated = await loadTestTemplates(lab?.id ?? null);
    setTemplates(updated);
    setEditing(null);
    setSavedMsg(`Saved "${editing.name}" to your lab test catalog.`);
  };

  return (
    <AppShell requireRole="lab">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Lab Test Catalog &amp; Custom Builder
            </h1>
            <p className="text-sm text-slate-600">
              Customize reference ranges/units on standard tests or create brand-new tests with formulas.
            </p>
          </div>
          {canEditCatalog && (
            <button
              type="button"
              onClick={startNewTest}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Create Custom Test
            </button>
          )}
        </div>

        {!canEditCatalog && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              {profile && !profile.isActive
                ? 'Your account is disabled. Test catalog editing is blocked.'
                : 'Read-only view: Only the Lab Admin or staff granted Catalog permission can add or edit test templates for your lab.'}
            </span>
          </div>
        )}

        {savedMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            <span>{savedMsg}</span>
          </div>
        )}

        {loadingTemplates ? (
          <CardsGridSkeleton
            cards={6}
            colsClass="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          />
        ) : (
          <div className="space-y-3">
            {groupedDepartments.map(({ department, items }) => {
              const deptOpen = openDepartments[department] ?? false;
              return (
                <section
                  key={department}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => toggleDepartment(department)}
                    className="flex w-full items-center justify-between gap-3 bg-slate-50/80 px-4 py-3 text-left hover:bg-slate-100/70"
                  >
                    <div className="flex items-center gap-2">
                      {deptOpen ? (
                        <ChevronDown className="h-4 w-4 text-teal-700" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      )}
                      <FlaskConical className="h-4 w-4 text-teal-700" />
                      <span className="text-sm font-bold text-slate-900">
                        {department}
                      </span>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                      {items.length} {items.length === 1 ? 'test' : 'tests'}
                    </span>
                  </button>

                  {deptOpen && (
                    <div className="divide-y divide-slate-100 border-t border-slate-200">
                      {items.map((tpl) => {
                        const testOpen = openTestIds[tpl.id] ?? false;
                        return (
                          <div key={tpl.id} className="bg-white">
                            <button
                              type="button"
                              onClick={() => toggleTestAccordion(tpl.id)}
                              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50/70"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  {testOpen ? (
                                    <ChevronDown className="h-4 w-4 shrink-0 text-teal-700" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                  )}
                                  <span className="rounded-md bg-teal-50 px-2 py-0.5 text-xs font-bold text-teal-800">
                                    {tpl.code}
                                  </span>
                                  <span className="font-semibold text-slate-900">
                                    {tpl.name}
                                  </span>
                                  <span
                                    className={cn(
                                      'rounded-full px-2 py-0.5 text-[10px] font-medium',
                                      tpl.labId
                                        ? 'bg-sky-50 text-sky-700'
                                        : 'bg-slate-100 text-slate-600'
                                    )}
                                  >
                                    {tpl.labId
                                      ? 'Lab Customized'
                                      : 'Master Catalog'}
                                  </span>
                                </div>
                                <div className="mt-0.5 pl-6 text-xs text-slate-500">
                                  {tpl.parameters.length} parameters •{' '}
                                  {tpl.sampleType}
                                  {tpl.method ? ` • ${tpl.method}` : ''}
                                </div>
                              </div>
                            </button>

                            {testOpen && (
                              <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-3 sm:px-6">
                                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                                  <table className="w-full text-left text-xs">
                                    <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                      <tr>
                                        <th className="px-3 py-2">Parameter</th>
                                        <th className="px-3 py-2">Unit</th>
                                        <th className="px-3 py-2">
                                          Biological Reference Range
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {tpl.parameters.map((param) => (
                                        <tr key={param.id}>
                                          <td className="px-3 py-2 font-medium text-slate-900">
                                            {param.name}
                                            {param.formula && (
                                              <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-mono text-indigo-700">
                                                = {param.formula}
                                              </span>
                                            )}
                                          </td>
                                          <td className="px-3 py-2 text-slate-600">
                                            {param.unit || '—'}
                                          </td>
                                          <td className="px-3 py-2 text-slate-700">
                                            {formatRangeSummary(
                                              param.referenceRanges
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>

                                {tpl.notesTemplate && (
                                  <p className="mt-2 text-xs text-slate-600">
                                    <span className="font-semibold">
                                      Clinical Note:
                                    </span>{' '}
                                    {tpl.notesTemplate}
                                  </p>
                                )}

                                {canEditCatalog && (
                                  <div className="mt-3 flex justify-end">
                                    <button
                                      type="button"
                                      onClick={() => startCustomize(tpl)}
                                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                      {tpl.labId
                                        ? 'Edit Test'
                                        : 'Customize for Lab'}
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

        {/* Test Builder / Customizer Modal */}
        {editing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <form
              onSubmit={handleSaveTemplate}
              className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FlaskConical className="h-5 w-5 text-teal-700" />
                  <h2 className="text-lg font-bold text-slate-900">
                    {editing.name || 'New Custom Pathology Test'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Test Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.name}
                    onChange={(e) =>
                      setEditing({ ...editing, name: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Short Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.code}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        code: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.department}
                    onChange={(e) =>
                      setEditing({ ...editing, department: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Sample Type
                  </label>
                  <input
                    type="text"
                    value={editing.sampleType}
                    onChange={(e) =>
                      setEditing({ ...editing, sampleType: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Method
                  </label>
                  <input
                    type="text"
                    value={editing.method ?? ''}
                    onChange={(e) =>
                      setEditing({ ...editing, method: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Parameters ({editing.parameters.length})
                  </h3>
                  <button
                    type="button"
                    onClick={addParameterRow}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Parameter
                  </button>
                </div>

                <div className="space-y-3">
                  {editing.parameters.map((param, idx) => (
                    <div
                      key={param.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="grid gap-2 sm:grid-cols-12">
                        <input
                          type="text"
                          required
                          placeholder="Parameter Name"
                          value={param.name}
                          onChange={(e) => {
                            const next = [...editing.parameters];
                            next[idx] = { ...param, name: e.target.value };
                            setEditing({ ...editing, parameters: next });
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-4"
                        />
                        <input
                          type="text"
                          required
                          placeholder="key (e.g. vit_d)"
                          value={param.key}
                          onChange={(e) => {
                            const next = [...editing.parameters];
                            next[idx] = {
                              ...param,
                              key: e.target.value.replace(/[^a-zA-Z0-9_]/g, '_'),
                            };
                            setEditing({ ...editing, parameters: next });
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                        />
                        <select
                          value={param.inputType}
                          onChange={(e) => {
                            const next = [...editing.parameters];
                            next[idx] = {
                              ...param,
                              inputType: e.target.value as ParameterInputType,
                            };
                            setEditing({ ...editing, parameters: next });
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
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
                          placeholder="Unit"
                          value={param.unit ?? ''}
                          onChange={(e) => {
                            const next = [...editing.parameters];
                            next[idx] = { ...param, unit: e.target.value };
                            setEditing({ ...editing, parameters: next });
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setEditing({
                              ...editing,
                              parameters: editing.parameters.filter(
                                (_, i) => i !== idx
                              ),
                            });
                          }}
                          className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 sm:col-span-2"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {param.inputType === 'calculated' && (
                        <input
                          type="text"
                          placeholder="Formula using parameter keys, e.g. (hb / rbc) * 10"
                          value={param.formula ?? ''}
                          onChange={(e) => {
                            const next = [...editing.parameters];
                            next[idx] = { ...param, formula: e.target.value };
                            setEditing({ ...editing, parameters: next });
                          }}
                          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                        />
                      )}

                      {param.inputType === 'select' && (
                        <input
                          type="text"
                          placeholder="Comma-separated options, e.g. Negative, Positive"
                          value={(param.options ?? []).join(', ')}
                          onChange={(e) => {
                            const next = [...editing.parameters];
                            next[idx] = {
                              ...param,
                              options: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            };
                            setEditing({ ...editing, parameters: next });
                          }}
                          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      )}

                      {(param.inputType === 'numeric' ||
                        param.inputType === 'calculated') && (
                        <div className="mt-2 grid gap-2 sm:grid-cols-3">
                          <input
                            type="number"
                            step="any"
                            placeholder="Min (Normal)"
                            value={param.referenceRanges[0]?.min ?? ''}
                            onChange={(e) => {
                              const next = [...editing.parameters];
                              const base = param.referenceRanges[0] ?? {
                                sex: 'all' as const,
                                displayText: '',
                              };
                              const val =
                                e.target.value === ''
                                  ? undefined
                                  : Number(e.target.value);
                              next[idx] = {
                                ...param,
                                referenceRanges: [
                                  {
                                    ...base,
                                    min: val,
                                    displayText:
                                      val !== undefined && base.max !== undefined
                                        ? `${val} - ${base.max}`
                                        : base.displayText,
                                  },
                                  ...param.referenceRanges.slice(1),
                                ],
                              };
                              setEditing({ ...editing, parameters: next });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="number"
                            step="any"
                            placeholder="Max (Normal)"
                            value={param.referenceRanges[0]?.max ?? ''}
                            onChange={(e) => {
                              const next = [...editing.parameters];
                              const base = param.referenceRanges[0] ?? {
                                sex: 'all' as const,
                                displayText: '',
                              };
                              const val =
                                e.target.value === ''
                                  ? undefined
                                  : Number(e.target.value);
                              next[idx] = {
                                ...param,
                                referenceRanges: [
                                  {
                                    ...base,
                                    max: val,
                                    displayText:
                                      base.min !== undefined && val !== undefined
                                        ? `${base.min} - ${val}`
                                        : base.displayText,
                                  },
                                  ...param.referenceRanges.slice(1),
                                ],
                              };
                              setEditing({ ...editing, parameters: next });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Display Range Text"
                            value={param.referenceRanges[0]?.displayText ?? ''}
                            onChange={(e) => {
                              const next = [...editing.parameters];
                              const base = param.referenceRanges[0] ?? {
                                sex: 'all' as const,
                                displayText: '',
                              };
                              next[idx] = {
                                ...param,
                                referenceRanges: [
                                  { ...base, displayText: e.target.value },
                                  ...param.referenceRanges.slice(1),
                                ],
                              };
                              setEditing({ ...editing, parameters: next });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  <Save className="h-4 w-4" />
                  Save Test Template
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
