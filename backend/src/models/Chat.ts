import { Schema, model, Document as MongoDocument } from "mongoose";

export interface ISource {
  documentName: string;
  pageNumber?: number;
}

export interface IChat extends MongoDocument {
  sessionId: string;
  question: string;
  answer: string;
  sources: ISource[];
  suggestedQuestions: string[];
  timestamp: Date;
}

const sourceSchema = new Schema<ISource>(
  {
    documentName: { type: String, required: true },
    pageNumber: { type: Number },
  },
  { _id: false }
);

const chatSchema = new Schema<IChat>({
  sessionId: { type: String, required: true, index: true },
  question: { type: String, required: true },
  answer: { type: String, required: true },
  sources: { type: [sourceSchema], default: [] },
  suggestedQuestions: { type: [String], default: [] },
  timestamp: { type: Date, default: Date.now },
});

export const Chat = model<IChat>("Chat", chatSchema);
