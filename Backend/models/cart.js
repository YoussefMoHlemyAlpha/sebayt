const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

/**
 * Server-persisted shopping cart (Feature 1, Decision 3).
 *
 * ⚠️ SCHEMA DIVERGENCE: this collection is NOT in `db_design`. It is a deliberate
 * addition (same precedent as `courseProgress`). The cart is intentionally THIN:
 * a line item stores ONLY a reference to a monetization plan — never a price.
 * Prices, discounts, and eligibility are ALWAYS re-resolved server-side at read
 * and checkout time, so a stale cart row can never be trusted to charge a price.
 *
 * One document per (LMS_ID, Student_ID).
 */
const cartItemSchema = new Schema(
  {
    monetizationPlanId: ObjectId,
    addedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const cartSchema = new Schema(
  {
    LMS_ID: ObjectId,
    Student_ID: ObjectId,
    items: [cartItemSchema]
  },
  { timestamps: true }
);

cartSchema.index({ LMS_ID: 1, Student_ID: 1 }, { unique: true });

const Cart = mongoose.model('Cart', cartSchema, 'carts');

const findCartByStudent = async (lmsId, studentId) => {
  return Cart.findOne({ LMS_ID: lmsId, Student_ID: studentId });
};

// Add a plan to the cart (idempotent — a plan can only appear once).
// `$addToSet` cannot safely enforce this on the whole embedded object because
// `addedAt` receives a fresh default each time, making repeated objects unequal.
const upsertCartItem = async (lmsId, studentId, monetizationPlanId) => {
  await Cart.updateOne(
    { LMS_ID: lmsId, Student_ID: studentId },
    { $setOnInsert: { LMS_ID: lmsId, Student_ID: studentId, items: [] } },
    { upsert: true }
  );

  const updated = await Cart.findOneAndUpdate(
    {
      LMS_ID: lmsId,
      Student_ID: studentId,
      'items.monetizationPlanId': { $ne: monetizationPlanId }
    },
    { $push: { items: { monetizationPlanId, addedAt: new Date() } } },
    { new: true }
  );

  return updated || findCartByStudent(lmsId, studentId);
};

const removeCartItem = async (lmsId, studentId, monetizationPlanId) => {
  return Cart.findOneAndUpdate(
    { LMS_ID: lmsId, Student_ID: studentId },
    { $pull: { items: { monetizationPlanId } } },
    { new: true }
  );
};

const clearCart = async (lmsId, studentId) => {
  return Cart.findOneAndUpdate(
    { LMS_ID: lmsId, Student_ID: studentId },
    { $set: { items: [] } },
    { new: true }
  );
};

module.exports = {
  Cart,
  findCartByStudent,
  upsertCartItem,
  removeCartItem,
  clearCart
};
