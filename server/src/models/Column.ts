
import mongoose, { Schema, Document, Types } from "mongoose";

export interface IColumn extends Document {
  board: Types.ObjectId;
  title: string;
  order: number;
}

const columnSchema = new Schema<IColumn>(
  {
    board: {
      type: Schema.Types.ObjectId,
      ref: "Board",
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50
    },
    order: {
      type: Number,
      required: true,
      default: 0
    }
  },
  { timestamps: true }
);

columnSchema.index({ board: 1, order: 1 });

export default mongoose.model<IColumn>("Column", columnSchema);
