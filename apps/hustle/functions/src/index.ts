import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { isApprovedRequest } from "./auth.js";
import { getExternalAdminFirestore } from "./db.js";
import { SIMPLYSENT_CATALOG_DATABASE_ID, SIMPLYSENT_FIREBASE_PROJECT_ID, getSimplysentBoard, getSimplysentProducts, handleHustleApiRequest } from "./simplysent-api.js";

const todoistApiKey = defineSecret("TODOIST_API_KEY");

// Reads the Simplysent product catalog in another project: this Function's service
// account needs roles/datastore.viewer on the simplysentai project.
export const hustleApi = onRequest({ region: "europe-west2", secrets: [todoistApiKey, "NOMOS_APPROVED_EMAILS"], cors: false, invoker: "public" }, async (req, res) => {
  const result = await handleHustleApiRequest(req.method, req.path, {
    isApproved: () => isApprovedRequest(req),
    loadBoard: () => getSimplysentBoard(todoistApiKey.value()),
    loadProducts: () => getSimplysentProducts(getExternalAdminFirestore({ projectId: SIMPLYSENT_FIREBASE_PROJECT_ID, databaseId: SIMPLYSENT_CATALOG_DATABASE_ID })),
  });
  if (result.status === 502) console.error(result.body);
  res.status(result.status).json(result.body);
});
