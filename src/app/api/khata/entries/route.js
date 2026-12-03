import { withTransaction } from "@/lib/mongodb";
import { route, created, parseBody } from "@/lib/api";
import { khataEntrySchema } from "@/lib/validation";
import {
  buildWorkEntry,
  requireLot,
  requireNoSimilarWork,
  requireOperations,
  requirePiecesLeft,
  requireWorker,
} from "@/lib/wages";
import { requireCut } from "@/lib/khata";
import { requireRunning } from "@/lib/lots";
import { lotCategory, rateCardOf } from "@/lib/operations";
import { cardRateOf } from "@/constants/operations";
import { workRefOf } from "@/constants/wages";

/**
 * POST /api/khata/entries  { workerId, operationId, cutId | lotId, pieces, rate?, payType?, amount?, date?, note? }
 * Admin only. One line of the stitching khata: a worker did pieces of an operation on a khata cut or an invoice. The
 * wage is pieces × rate (the rate typed, else the invoice's rate card, else the operation's own rate), or the fixed
 * amount. A stopped invoice takes no work, and no operation may go past the pieces of its cut or invoice, every
 * worker's work counted (409, naming who wrote what — so a cut's work can't be entered, and paid, twice). Work that
 * looks entered already under another operation's name ("bataick" / "ghodda bataick") is refused too (409) unless
 * `sameWorkOk` says the owner confirmed it is other work.
 */
export const POST = route(async (request, { session }) => {
  const input = await parseBody(request, khataEntrySchema);
  const entry = await withTransaction(async (db, tx) => {
    // One after the other: operations of a transaction share its session and must not run in parallel.
    const worker = await requireWorker(db, input.workerId, tx);
    const operation = (await requireOperations(db, [input.operationId], tx)).get(input.operationId);
    let lot = null;
    let cut = null;
    let rate = input.rate;
    if (input.lotId) {
      lot = await requireLot(db, input.lotId, tx);
      requireRunning(lot);
      rate ??= cardRateOf(await rateCardOf(db, await lotCategory(db, lot, tx), tx), operation._id) ?? undefined;
    } else {
      cut = await requireCut(db, input.cutId, tx);
    }
    const { limit, label } = workRefOf({ lot, cut });
    await requirePiecesLeft(db, tx, {
      ref: lot ? { lotId: lot._id } : { cutId: cut._id },
      operationId: operation._id,
      operationName: operation.name,
      pieces: input.pieces,
      limit,
      label,
    });
    if (!input.sameWorkOk) {
      await requireNoSimilarWork(db, tx, {
        ref: lot ? { lotId: lot._id } : { cutId: cut._id },
        operationId: operation._id,
        operationName: operation.name,
        label,
      });
    }
    const doc = buildWorkEntry({
      lot,
      cut,
      operation,
      worker,
      pieces: input.pieces,
      rate,
      payType: input.payType,
      amount: input.amount,
      date: input.date,
      note: input.note,
      session,
    });
    const { insertedId } = await db.collection("work_entries").insertOne(doc, { session: tx });
    return { _id: insertedId, ...doc };
  });
  return created(entry);
});
