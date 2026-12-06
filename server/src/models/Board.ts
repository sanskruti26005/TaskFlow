
import mongoose, { Schema, Document, Types } from "mongoose";

export interface IBoard extends Document {
  name: string;
  description: string;
  owner: Types.ObjectId;
  members: Types.ObjectId[];
  inviteCode: string;
}

const boardSchema = new Schema<IBoard>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    description: {
      type: String,
      default: "",
      maxlength: 500
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    members: [{
      type: Schema.Types.ObjectId,
      ref: "User"
    }],
    inviteCode: {
      type: String,
      unique: true,
      sparse: true
    }
  },
  { timestamps: true }
);

boardSchema.index({ members: 1 });

export default mongoose.model<IBoard>("Board", boardSchema);
