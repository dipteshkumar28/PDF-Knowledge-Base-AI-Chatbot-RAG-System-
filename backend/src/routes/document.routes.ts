import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { uploadPdf } from "../middleware/upload";
import {
  uploadDocument,
  listDocuments,
  deleteDocument,
  reprocessDocument,
} from "../controllers/document.controller";

const router = Router();

router.use(requireAuth); // all document management routes require admin auth

router.post("/upload", uploadPdf.single("file"), uploadDocument);
router.get("/", listDocuments); // supports ?search=&page=&limit=
router.delete("/:id", deleteDocument);
router.post("/:id/reprocess", reprocessDocument);

export default router;
