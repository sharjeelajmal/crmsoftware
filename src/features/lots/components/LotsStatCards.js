"use client";

import { motion } from "framer-motion";
import { Droplets, FileText, Inbox, Layers, Package, PackageCheck, Scissors, Send, Shirt } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { containerVariants } from "@/constants/animations";
import { plural } from "@/constants/dashboard";
import {
  PIPELINE_PIECE_LABELS,
  PIPELINE_STEPS,
  STAGE_PIECE_KEYS,
  STAGE_PIECE_LABELS,
  pipelinePieces,
  stagePieces,
} from "@/constants/stagePieces";

const STAGE_ICONS = { invoices: FileText, received: Inbox, out: Send, lying: Shirt };
const PIPELINE_ICONS = {
  cut: Scissors,
  atCutting: Layers,
  inStitching: Shirt,
  atWashing: Droplets,
  inPacking: Package,
  ready: PackageCheck,
};

const STAGE_GRID = "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6";
const PIPELINE_GRID = "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4";

const number = (n) => n.toLocaleString("en-US");
const pcs = (n) => `${number(n)} pcs`;

/**
 * "All": pieces cut in all, then where they lie now, step by step (src/constants/stagePieces.js, pipelinePieces).
 * The first box says where the rest went (dispatched, short), so the boxes add up; each step says its invoices.
 */
const pipelineCards = (lots) => {
  const totals = pipelinePieces(lots);
  const gone = [`${number(totals.dispatched)} dispatched`];
  if (totals.short > 0) gone.push(`${number(totals.short)} short`);
  const cut = {
    key: "cut",
    value: totals.cut,
    note: gone.join(" · "),
    attrs: { "data-dispatched": totals.dispatched, "data-short": totals.short },
  };
  const steps = Object.entries(PIPELINE_STEPS).map(([key, stage]) => {
    const invoices = totals.invoicesAt[stage];
    return {
      key,
      value: totals[key],
      note: `${number(invoices)} ${plural(invoices, "invoice")}`,
      attrs: { "data-invoices": invoices },
    };
  });
  return [cut, ...steps].map((card) => ({
    ...card,
    icon: PIPELINE_ICONS[card.key],
    title: PIPELINE_PIECE_LABELS[card.key],
    // A small "pcs", so the number fits a narrow tile.
    shown: (
      <>
        {number(card.value)}
        <span className="text-sm font-light"> pcs</span>
      </>
    ),
  }));
};

/** A stage tab: that stage's invoices and pieces — came in, gone on, still lying (src/constants/stagePieces.js). */
const stageCards = (lots, stage) => {
  const totals = stagePieces(lots, stage);
  const labels = STAGE_PIECE_LABELS[stage];
  return STAGE_PIECE_KEYS.map((key) => ({
    key,
    icon: STAGE_ICONS[key],
    title: labels[key],
    value: totals[key],
    shown: key === "invoices" ? totals[key] : pcs(totals[key]),
    // Pieces lost at this stage, so the boxes add up: received = sent on + lying + short.
    note: key === "received" && totals.short > 0 ? `${pcs(totals.short)} short` : undefined,
  }));
};

/**
 * The boxes on top of the Invoices page. They follow the stage tab (not the search box): `lots` must be every invoice,
 * since a stage's "received" and "sent on" also count invoices that have moved past it.
 */
export function LotsStatCards({ stage, lots }) {
  const onStage = Boolean(stage && STAGE_PIECE_LABELS[stage]);
  const cards = onStage ? stageCards(lots, stage) : pipelineCards(lots);
  return (
    <motion.div
      // All (six narrow tiles) and the stage tabs (four) are separate grids, each animating in when it appears.
      key={onStage ? "stage" : "all"}
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={onStage ? STAGE_GRID : PIPELINE_GRID}
      data-testid="lots-stats"
      data-stage={stage || "all"}
    >
      {cards.map((card, index) => (
        // Keyed by position: switching stage tabs updates the same tiles instead of mounting new (hidden) ones.
        <StatCard
          key={index}
          icon={card.icon}
          title={card.title}
          value={card.shown ?? card.value}
          note={card.note}
          compact={!onStage}
          data-testid={`lots-stat-${card.key}`}
          data-value={card.value}
          {...card.attrs}
        />
      ))}
    </motion.div>
  );
}

export default LotsStatCards;
