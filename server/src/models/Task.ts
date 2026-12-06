
import mongoose, { Schema, Document, Types } from "mongoose";

export interface ITask extends Document {
  board: Types.ObjectId;
  column: Types.ObjectId;
  title: string;
  description: string;
  labels: string[];
  order: number;
  createdBy: Types.ObjectId;
  assignedTo?: Types.ObjectId;
  dueDate?: Date;
}

const taskSchema = new Schema<ITask>(
  {
    board: {
      type: Schema.Types.ObjectId,
      ref: "Board",
      required: true
    },
    column: {
      type: Schema.Types.ObjectId,
      ref: "Column",
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150
    },
    description: {
      type: String,
      default: "",
      maxlength: 2000
    },
    labels: {
      type: [String],
      default: []
    },
    order: {
      type: Number,
      default: 0
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User"
    },
    dueDate: Date
  },
  { timestamps: true }
);

taskSchema.index({ board: 1, column: 1, order: 1 });

export default mongoose.model<ITask>("Task", taskSchema);
