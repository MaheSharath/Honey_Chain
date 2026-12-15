"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { RouteGuard } from "@/components/RouteGuard";
import { useAuth } from "@/context/AuthContext";
import { ApiaryRecord } from "@/lib/types";
import { StateDistrictAutocomplete } from "@/components/StateDistrictAutocomplete";
import { Pencil, Plus, Trash2, X } from "lucide-react";

interface ApiaryFormState {
  name: string;
  state: string;
  district: string;
  village: string;
  pincode: string;
  floralSource: string;
  numHives: string;
}

const EMPTY_FORM: ApiaryFormState = {
  name: "",
  state: "",
  district: "",
  village: "",
  pincode: "",
  floralSource: "",
  numHives: "8",
};

export default function ApiariesPage() {
  const { showToast } = useAuth();
  const [apiaries, setApiaries] = useState<ApiaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ApiaryFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ApiaryRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchApiaries = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/apiaries", { cache: "no-store" });
      const data = (await res.json()) as {
        apiaries?: ApiaryRecord[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load apiaries");
      setApiaries(data.apiaries ?? []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load apiaries"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApiaries();
  }, [fetchApiaries]);

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Apiary name is required";
    if (form.state.trim().length < 2) errs.state = "State is required";
    if (form.district.trim().length < 2) errs.district = "District is required";
    if (form.village.trim().length < 2) errs.village = "Village is required";
    if (!/^\d{6}$/.test(form.pincode.trim()))
      errs.pincode = "Enter a valid 6-digit pincode";
    if (form.floralSource.trim().length < 2)
      errs.floralSource = "Floral source is required";
    const h = Number(form.numHives);
    if (!Number.isInteger(h) || h < 1 || h > 5000)
      errs.numHives = "Enter 1 to 5000 hives";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch("/api/apiaries", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          name: form.name.trim(),
          state: form.state.trim(),
          district: form.district.trim(),
          village: form.village.trim(),
          pincode: form.pincode.trim(),
          floralSource: form.floralSource.trim(),
          numHives: Number(form.numHives),
        }),
      });
      const data = (await res.json()) as {
        apiary?: ApiaryRecord;
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      if (!res.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        showToast(data.error || "Could not save apiary", "error");
        return;
      }

      showToast(
        editingId
          ? `Apiary ${data.apiary?.code} updated`
          : `Apiary ${data.apiary?.code} added`
      );
      setForm(EMPTY_FORM);
      setEditingId(null);
      setShowAddForm(false);
      await fetchApiaries();
    } catch {
      showToast("Network error saving apiary", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (a: ApiaryRecord) => {
    setEditingId(a.id);
    setForm({
      name: a.name,
      state: a.state,
      district: a.district,
      village: a.village,
      pincode: a.pincode,
      floralSource: a.floralSource,
      numHives: String(a.numHives),
    });
    setFieldErrors({});
    setShowAddForm(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/apiaries?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error || "Delete failed", "error");
        return;
      }
      showToast(`Deleted apiary ${deleteTarget.code}`);
      setDeleteTarget(null);
      await fetchApiaries();
    } catch {
      showToast("Network error deleting apiary", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <RouteGuard allowedRoles={["farmer"]}>
      <AppShell>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
                Apiaries
              </h1>
              <p className="mt-1 text-sm text-neutral-600">
                Register your beekeeping locations, floral sources, and hive counts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
                setFieldErrors({});
                setShowAddForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800"
            >
              <Plus className="h-4 w-4" />
              Add apiary
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
            >
              <div className="flex items-center justify-between border-b border-[#EDE6D6] pb-3">
                <h2 className="text-[15px] font-semibold text-neutral-900">
                  {editingId ? "Edit apiary" : "Add apiary"}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm(false);
                    setEditingId(null);
                  }}
                  className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                    Apiary Name
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="Hive06"
                    className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  />
                  {fieldErrors.name && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                <StateDistrictAutocomplete
                  stateValue={form.state}
                  districtValue={form.district}
                  stateError={fieldErrors.state}
                  districtError={fieldErrors.district}
                  onChange={({ state, district }) =>
                    setForm((prev) => ({ ...prev, state, district }))
                  }
                />

                {[
                  {
                    key: "village",
                    label: "Village",
                    placeholder: "Paderu",
                  },
                  {
                    key: "pincode",
                    label: "6-Digit Pincode",
                    placeholder: "531024",
                  },
                  {
                    key: "floralSource",
                    label: "Floral Source",
                    placeholder: "Wild forest flora",
                  },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                      {f.label}
                    </label>
                    <input
                      type="text"
                      value={form[f.key as keyof ApiaryFormState]}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          [f.key]:
                            f.key === "pincode"
                              ? e.target.value.replace(/\D/g, "").slice(0, 6)
                              : e.target.value,
                        }))
                      }
                      placeholder={f.placeholder}
                      className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                    />
                    {fieldErrors[f.key] && (
                      <p className="mt-1 text-xs text-red-600">
                        {fieldErrors[f.key]}
                      </p>
                    )}
                  </div>
                ))}

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
                    Number of Hives
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="5000"
                    value={form.numHives}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, numHives: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#EDE6D6] px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none"
                  />
                  {fieldErrors.numHives && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.numHives}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm(false);
                    setEditingId(null);
                  }}
                  className="rounded-lg border border-[#EDE6D6] bg-white px-4 py-2 text-sm font-semibold text-neutral-800 hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
                >
                  {submitting
                    ? "Saving..."
                    : editingId
                      ? "Save changes"
                      : "Save apiary"}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-2xl border border-[#EDE6D6] bg-white"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {loadError}
            </div>
          ) : apiaries.length === 0 ? (
            <div className="rounded-2xl border border-[#EDE6D6] bg-white p-8 text-center shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <p className="text-[15px] font-semibold text-neutral-900">
                No apiaries registered yet
              </p>
              <p className="mt-1 text-sm text-neutral-600">
                Click &ldquo;Add apiary&rdquo; above to register your first beekeeping site.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {apiaries.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl border border-[#EDE6D6] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[15px] font-semibold text-neutral-900">
                        {a.name}
                      </h3>
                      <p className="mt-0.5 font-mono text-xs font-semibold text-amber-800">
                        {a.code}
                      </p>
                    </div>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      {a.numHives} hives
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-neutral-700">
                    {a.village}, {a.district}, {a.state}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    Pincode {a.pincode} &middot; Floral: {a.floralSource}
                  </p>

                  <div className="mt-4 flex justify-end gap-2 border-t border-[#EDE6D6] pt-3">
                    <button
                      type="button"
                      onClick={() => startEdit(a)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#EDE6D6] bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(a)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {deleteTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-sm rounded-2xl border border-[#EDE6D6] bg-white p-6 shadow-xl">
                <h3 className="text-[15px] font-semibold text-neutral-900">
                  Delete apiary {deleteTarget.code}?
                </h3>
                <p className="mt-1 text-sm text-neutral-600">
                  This will remove <strong>{deleteTarget.name}</strong> permanently.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="rounded-lg border border-[#EDE6D6] bg-white px-4 py-2 text-sm font-semibold text-neutral-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleConfirmDelete}
                    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {deleting ? "Deleting..." : "Confirm delete"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </AppShell>
    </RouteGuard>
  );
}
