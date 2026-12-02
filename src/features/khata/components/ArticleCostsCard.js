"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ListChecks, Plus, Shirt } from "lucide-react";
import { itemVariants } from "@/constants/animations";
import { articleKey } from "@/constants/wages";
import { formatMoney } from "@/lib/format";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { SuggestInput } from "@/components/ui/SuggestInput";
import { useToast } from "@/components/ui/ToastProvider";
import { RateCardModal } from "@/features/wages/components/RateCardModal";

/** The article's operations as rate-card items: its own list when set, else every operation shown (worked on it). */
const itemsOf = (row) => (row?.operations ?? []).map((op) => ({ operationId: op.operationId, rate: op.rate }));

function ArticleCost({ row, onSetOperations }) {
  const [open, setOpen] = useState(false);
  return (
    <li
      className="rounded-xl border border-gray-100 bg-white"
      data-testid="article-cost"
      data-article={row.article}
      data-per-piece={row.perPiece}
      data-has-list={row.hasList ? "true" : "false"}
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="w-full flex items-center gap-3 p-3 text-left cursor-pointer"
        data-testid="article-cost-toggle"
      >
        <span className="flex-grow min-w-0">
          <span className="block font-semibold text-gray-800 [overflow-wrap:anywhere]">{row.article}</span>
          <span className="block text-xs text-gray-500">
            {row.operations.length} {row.operations.length === 1 ? "operation" : "operations"}
            {row.hasList ? " · list set" : " · from the work entered"}
          </span>
        </span>
        <span className="text-right whitespace-nowrap">
          <span className="block text-lg font-bold text-primary tabular-nums">{formatMoney(row.perPiece)}</span>
          <span className="block text-[11px] text-gray-500">per piece</span>
        </span>
        <ChevronDown size={16} className={`shrink-0 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul
          className="border-t border-gray-100 px-3 py-2 text-sm divide-y divide-gray-50"
          data-testid="article-cost-ops"
        >
          {row.operations.map((op) => (
            <li
              key={op.operationId}
              className="flex items-center justify-between gap-3 py-1.5"
              data-testid="article-cost-op"
              data-operation={op.name}
              data-rate={op.rate}
            >
              <span className="min-w-0 text-gray-700 [overflow-wrap:anywhere]">
                {op.name}
                <span className="text-xs text-gray-400"> · {op.worked ? `${op.pieces} pcs` : "no work yet"}</span>
                {row.hasList && !op.inList && (
                  <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                    worked, not on list
                  </span>
                )}
              </span>
              <span className="font-semibold text-gray-800 tabular-nums whitespace-nowrap">{formatMoney(op.rate)}</span>
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 pt-2 font-bold text-gray-800">
            <span>One piece</span>
            <span className="tabular-nums">{formatMoney(row.perPiece)}</span>
          </li>
        </ul>
      )}
      <div className="border-t border-gray-100 px-3 py-2">
        <button
          type="button"
          onClick={() => onSetOperations(row)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
          data-testid="article-cost-set"
        >
          <ListChecks size={14} /> Set operations
        </button>
      </div>
    </li>
  );
}

/** Names a new article (or picks one from the cuts) before its operations are set. */
function ArticleNamePopup({ suggestions, onNext, onCancel }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const options = suggestions.map((value) => ({ value, label: value }));

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!name.trim()) {
      toast.info("Please enter the article name.");
      return;
    }
    onNext(name.trim().replace(/\s+/g, " "));
  };

  return (
    <Modal onClose={onCancel}>
      <form noValidate onSubmit={handleSubmit} className="space-y-4" data-testid="article-name-form">
        <h3 className="text-2xl font-bold text-center text-gray-800 mb-2">Add article</h3>
        <SuggestInput
          id="article-name"
          value={name}
          onChange={setName}
          onPick={(option) => setName(option.value)}
          options={options}
          maxLength={120}
          placeholder="Article (e.g. Sada Black Denim)"
          className="w-full p-3 bg-gray-100 rounded-xl outline-none focus:ring-2 focus:ring-primary"
          testId="article-name-input"
        />
        <p className="text-xs text-gray-500">
          Next you tick every operation this article needs and its rate — or copy them from another article.
        </p>
        <div className="flex justify-end pt-2">
          <Button type="submit" size="lg" className="w-full sm:w-auto" data-testid="article-name-submit">
            Next: set operations
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Per-piece stitching cost of each article (client, 2026-11-24, 12-02): every operation of the article with its rate,
 * added up — what one finished piece of Sada Denim, Goda, Baggy … comes to. "Set operations" lists all of an
 * article's operations and rates (even before their work is entered; "Copy from" another article); an operation
 * worked on it later shows up by itself at the rate it was last entered at. Opens into its operations.
 */
export function ArticleCostsCard({
  articles = [],
  isLoading = false,
  operations = [],
  articleNames = [],
  onSaveRecipe,
  isSaving = false,
}) {
  const [editing, setEditing] = useState(null); // { article, items }
  const [naming, setNaming] = useState(false);
  const shown = new Set(articles.map((row) => articleKey(row.article)));
  const suggestions = [...new Set(articleNames.map((name) => String(name || "").trim()).filter(Boolean))]
    .filter((name) => !shown.has(articleKey(name)))
    .sort((a, b) => a.localeCompare(b));

  const edit = (row) => setEditing({ article: row.article, items: itemsOf(row) });
  const startNew = (name) => {
    setNaming(false);
    const existing = articles.find((row) => articleKey(row.article) === articleKey(name));
    setEditing(existing ? { article: existing.article, items: itemsOf(existing) } : { article: name, items: [] });
  };
  const save = async (rows) => {
    if (await onSaveRecipe?.(editing.article, rows)) setEditing(null);
  };
  const otherCards = editing
    ? articles
        .filter((row) => articleKey(row.article) !== articleKey(editing.article) && row.operations.length > 0)
        .map((row) => ({ category: row.article, items: itemsOf(row) }))
    : [];

  return (
    <>
      <AnimatePresence>
        {naming && <ArticleNamePopup suggestions={suggestions} onNext={startNew} onCancel={() => setNaming(false)} />}
        {editing && (
          <RateCardModal
            key={editing.article}
            noun="article"
            category={editing.article}
            operations={operations}
            items={editing.items}
            otherCards={otherCards}
            isSaving={isSaving}
            onSave={save}
            onCancel={() => setEditing(null)}
          />
        )}
      </AnimatePresence>
      <motion.section
        variants={itemVariants}
        className="bg-white/80 backdrop-blur-sm p-4 sm:p-6 rounded-2xl shadow-lg"
        data-testid="article-costs"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800">
              <Shirt size={18} className="text-primary" /> Stitching cost per piece
            </h2>
            <p className="text-sm text-gray-500">
              Every operation of the article and its rate, added up. &ldquo;Set operations&rdquo; lists all of an
              article&apos;s operations; any other operation worked on it shows at the rate last entered.
            </p>
          </div>
          <Button
            variant="secondary"
            icon={Plus}
            onClick={() => setNaming(true)}
            className="shrink-0"
            data-testid="article-cost-add"
          >
            Add article
          </Button>
        </div>
        {isLoading && articles.length === 0 ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : articles.length === 0 ? (
          <p className="rounded-xl bg-surface-muted px-4 py-6 text-center text-sm text-gray-500">
            No articles yet. Add an article and set its operations, or enter work in a khata.
          </p>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
            {articles.map((row) => (
              <ArticleCost key={row.key || row.article} row={row} onSetOperations={edit} />
            ))}
          </ul>
        )}
      </motion.section>
    </>
  );
}

export default ArticleCostsCard;
