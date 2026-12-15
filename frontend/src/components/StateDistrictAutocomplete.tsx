"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  INDIA_STATES_DISTRICTS,
  INDIAN_STATES_AND_UTS,
} from "@/data/indiaStatesDistricts";
import { ChevronDown, MapPin, X } from "lucide-react";

export interface StateDistrictValue {
  state: string;
  district: string;
  formatted: string;
}

interface StateDistrictAutocompleteProps {
  stateValue: string;
  districtValue: string;
  onChange: (next: StateDistrictValue) => void;
  stateError?: string;
  districtError?: string;
}

function filterAndSortMatches(items: string[], query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;

  const prefixMatches: string[] = [];
  const containsMatches: string[] = [];

  for (const item of items) {
    const lower = item.toLowerCase();
    if (lower.startsWith(q)) {
      prefixMatches.push(item);
    } else if (lower.includes(q)) {
      containsMatches.push(item);
    }
  }

  return [...prefixMatches, ...containsMatches];
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <span>{text}</span>;

  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <span>{text}</span>;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);

  return (
    <span>
      {before}
      <strong className="font-bold text-amber-900">{match}</strong>
      {after}
    </span>
  );
}

export function StateDistrictAutocomplete({
  stateValue,
  districtValue,
  onChange,
  stateError,
  districtError,
}: StateDistrictAutocompleteProps) {
  const [stateOpen, setStateOpen] = useState(false);
  const [districtOpen, setDistrictOpen] = useState(false);
  const [stateHighlight, setStateHighlight] = useState(0);
  const [districtHighlight, setDistrictHighlight] = useState(0);

  const stateBoxRef = useRef<HTMLDivElement>(null);
  const districtBoxRef = useRef<HTMLDivElement>(null);
  const districtInputRef = useRef<HTMLInputElement>(null);

  const matchedStateKey = useMemo(() => {
    const found = INDIAN_STATES_AND_UTS.find(
      (s) => s.toLowerCase() === stateValue.trim().toLowerCase()
    );
    return found ?? null;
  }, [stateValue]);

  const stateOptions = useMemo(
    () => filterAndSortMatches(INDIAN_STATES_AND_UTS, stateValue),
    [stateValue]
  );

  const availableDistricts = useMemo(
    () => (matchedStateKey ? INDIA_STATES_DISTRICTS[matchedStateKey] : []),
    [matchedStateKey]
  );

  const districtOptions = useMemo(
    () => filterAndSortMatches(availableDistricts, districtValue),
    [availableDistricts, districtValue]
  );

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        stateBoxRef.current &&
        !stateBoxRef.current.contains(e.target as Node)
      ) {
        setStateOpen(false);
      }
      if (
        districtBoxRef.current &&
        !districtBoxRef.current.contains(e.target as Node)
      ) {
        setDistrictOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const selectState = (selectedState: string) => {
    onChange({
      state: selectedState,
      district: "",
      formatted: "",
    });
    setStateOpen(false);
    setStateHighlight(0);
    setDistrictHighlight(0);
    setTimeout(() => {
      districtInputRef.current?.focus();
      setDistrictOpen(true);
    }, 0);
  };

  const selectDistrict = (selectedDistrict: string) => {
    const finalState = matchedStateKey || stateValue;
    onChange({
      state: finalState,
      district: selectedDistrict,
      formatted:
        finalState && selectedDistrict
          ? `${selectedDistrict}, ${finalState}`
          : "",
    });
    setDistrictOpen(false);
    setDistrictHighlight(0);
  };

  const handleStateInputChange = (val: string) => {
    // Auto-reset district whenever state text changes or clears
    onChange({
      state: val,
      district: "",
      formatted: "",
    });
    setStateOpen(true);
    setStateHighlight(0);
  };

  const handleDistrictInputChange = (val: string) => {
    const finalState = matchedStateKey || stateValue;
    const exactDistrict = availableDistricts.find(
      (d) => d.toLowerCase() === val.trim().toLowerCase()
    );
    onChange({
      state: finalState,
      district: val,
      formatted:
        finalState && exactDistrict ? `${exactDistrict}, ${finalState}` : "",
    });
    setDistrictOpen(true);
    setDistrictHighlight(0);
  };

  const handleStateKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setStateOpen(true);
      setStateHighlight((prev) =>
        stateOptions.length > 0 ? (prev + 1) % stateOptions.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setStateOpen(true);
      setStateHighlight((prev) =>
        stateOptions.length > 0
          ? (prev - 1 + stateOptions.length) % stateOptions.length
          : 0
      );
    } else if (e.key === "Enter" && stateOpen && stateOptions.length > 0) {
      e.preventDefault();
      selectState(stateOptions[stateHighlight] ?? stateOptions[0]);
    } else if (e.key === "Escape") {
      setStateOpen(false);
    }
  };

  const handleDistrictKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setDistrictOpen(true);
      setDistrictHighlight((prev) =>
        districtOptions.length > 0 ? (prev + 1) % districtOptions.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setDistrictOpen(true);
      setDistrictHighlight((prev) =>
        districtOptions.length > 0
          ? (prev - 1 + districtOptions.length) % districtOptions.length
          : 0
      );
    } else if (
      e.key === "Enter" &&
      districtOpen &&
      districtOptions.length > 0
    ) {
      e.preventDefault();
      selectDistrict(districtOptions[districtHighlight] ?? districtOptions[0]);
    } else if (e.key === "Escape") {
      setDistrictOpen(false);
    }
  };

  return (
    <>
      {/* State / UT Autocomplete */}
      <div ref={stateBoxRef} className="relative">
        <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
          State / Union Territory
        </label>
        <div className="relative mt-1">
          <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-amber-600" />
          <input
            type="text"
            role="combobox"
            aria-expanded={stateOpen}
            aria-autocomplete="list"
            value={stateValue}
            onFocus={() => setStateOpen(true)}
            onChange={(e) => handleStateInputChange(e.target.value)}
            onKeyDown={handleStateKeyDown}
            placeholder="Type e.g. K for Karnataka..."
            className="w-full rounded-lg border border-[#EDE6D6] bg-white py-2 pl-9 pr-8 text-sm text-neutral-900 focus:border-amber-600 focus:outline-none"
          />
          {stateValue ? (
            <button
              type="button"
              aria-label="Clear state"
              onClick={() => {
                onChange({ state: "", district: "", formatted: "" });
                setStateOpen(true);
              }}
              className="absolute right-2.5 top-2.5 text-neutral-400 hover:text-neutral-700"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-neutral-400" />
          )}
        </div>

        {stateOpen && (
          <ul
            role="listbox"
            className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-[#EDE6D6] bg-white py-1 shadow-lg"
          >
            {stateOptions.length === 0 ? (
              <li className="px-3 py-2 text-xs text-neutral-500">
                No matching Indian State or UT
              </li>
            ) : (
              stateOptions.map((st, idx) => (
                <li key={st}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectState(st);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition ${
                      idx === stateHighlight
                        ? "bg-amber-50 text-amber-950"
                        : "text-neutral-800 hover:bg-neutral-50"
                    }`}
                  >
                    <HighlightMatch text={st} query={stateValue} />
                    <span className="text-[11px] text-neutral-400">
                      {INDIA_STATES_DISTRICTS[st].length}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
        {stateError && (
          <p className="mt-1 text-xs text-red-600">{stateError}</p>
        )}
      </div>

      {/* Dependent District Selector & Filter */}
      <div ref={districtBoxRef} className="relative">
        <label className="block text-xs font-medium uppercase tracking-wide text-neutral-500">
          District
        </label>
        <div className="relative mt-1">
          <input
            ref={districtInputRef}
            type="text"
            role="combobox"
            aria-expanded={districtOpen}
            aria-autocomplete="list"
            disabled={!matchedStateKey}
            value={districtValue}
            onFocus={() => {
              if (matchedStateKey) setDistrictOpen(true);
            }}
            onChange={(e) => handleDistrictInputChange(e.target.value)}
            onKeyDown={handleDistrictKeyDown}
            placeholder={
              matchedStateKey
                ? `Select or filter in ${matchedStateKey}...`
                : "Select a State first"
            }
            className="w-full rounded-lg border border-[#EDE6D6] bg-white py-2 pl-3 pr-8 text-sm text-neutral-900 focus:border-amber-600 focus:outline-none disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-400"
          />
          {districtValue && matchedStateKey ? (
            <button
              type="button"
              aria-label="Clear district"
              onClick={() => {
                onChange({
                  state: matchedStateKey,
                  district: "",
                  formatted: "",
                });
                setDistrictOpen(true);
              }}
              className="absolute right-2.5 top-2.5 text-neutral-400 hover:text-neutral-700"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-neutral-400" />
          )}
        </div>

        {districtOpen && matchedStateKey && (
          <ul
            role="listbox"
            className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-[#EDE6D6] bg-white py-1 shadow-lg"
          >
            {districtOptions.length === 0 ? (
              <li className="px-3 py-2 text-xs text-neutral-500">
                No matching district in {matchedStateKey}
              </li>
            ) : (
              districtOptions.map((dist, idx) => (
                <li key={dist}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectDistrict(dist);
                    }}
                    className={`block w-full px-3 py-2 text-left text-sm transition ${
                      idx === districtHighlight
                        ? "bg-amber-50 text-amber-950"
                        : "text-neutral-800 hover:bg-neutral-50"
                    }`}
                  >
                    <HighlightMatch text={dist} query={districtValue} />
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
        {districtError && (
          <p className="mt-1 text-xs text-red-600">{districtError}</p>
        )}
      </div>
    </>
  );
}
