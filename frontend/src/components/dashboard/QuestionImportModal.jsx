'use client';

import { useMemo, useState } from 'react';
import { inputClassName } from '@/components/dashboard/formStyles';

/**
 * Modal picker for importing existing question-bank questions into a quiz.
 * `bankQuestions` is the full bank; questions already in the quiz (`excludeIds`)
 * are filtered out. Calls `onImport(selectedIds)` with the chosen ids.
 */
export default function QuestionImportModal({ bankQuestions, excludeIds, onImport, onClose }) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState([]);

  const excludeSet = useMemo(() => new Set((excludeIds || []).map(String)), [excludeIds]);

  const available = useMemo(() => {
    const term = search.trim().toLowerCase();
    return bankQuestions.filter((item) => {
      if (excludeSet.has(String(item.id))) {
        return false;
      }
      if (!term) {
        return true;
      }
      return item.questionText.toLowerCase().includes(term);
    });
  }, [bankQuestions, excludeSet, search]);

  const toggle = (id) => {
    const key = String(id);
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const confirm = () => {
    if (selected.length > 0) {
      onImport(selected);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="glass-panel flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl p-6">
        <h2 className="font-display text-xl font-bold text-white">Import from question bank</h2>
        <p className="mt-1 text-sm text-gray-400">
          Pick existing questions to add to this quiz. Questions already in the quiz are hidden.
        </p>

        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search questions…"
          className={`${inputClassName} mt-4`}
        />

        <div className="mt-4 flex-1 space-y-2 overflow-y-auto rounded-lg border border-brand-blue-lighter/60 p-3">
          {bankQuestions.length === 0 ? (
            <p className="p-4 text-sm text-gray-500">
              The question bank is empty. Use “Add new question” to create one.
            </p>
          ) : available.length === 0 ? (
            <p className="p-4 text-sm text-gray-500">No matching questions to import.</p>
          ) : (
            available.map((item) => {
              const checked = selected.includes(String(item.id));

              return (
                <label
                  key={item.id}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition ${
                    checked
                      ? 'border-brand-gold/50 bg-brand-gold/10'
                      : 'border-brand-blue-lighter/70 bg-brand-blue/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(item.id)}
                    className="mt-1 accent-[#FFD700]"
                  />
                  <span className="text-sm text-white">
                    {item.questionText}
                    <span className="ml-2 text-xs text-gray-400">
                      ({item.questionType}, {item.points} pts
                      {item.learningOutcome?.name ? ` · ${item.learningOutcome.name}` : ''})
                    </span>
                  </span>
                </label>
              );
            })
          )}
        </div>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={confirm}
            disabled={selected.length === 0}
            className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60"
          >
            Add selected{selected.length > 0 ? ` (${selected.length})` : ''}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary px-5 py-2.5 text-sm">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
