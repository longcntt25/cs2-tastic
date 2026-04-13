/**
 * CS2 Tastic — Google Apps Script API
 * Handles: READ (doGet), ADD / UPDATE / DELETE (doPost)
 * Sheet structure — Column A: ID | B: Map | C: Side | D: Site | E: Name | F: YouTubeLink
 */

const MASTER_KEY  = "admin123"; // Must match admin.js
const COL_HEADERS = ["ID", "Map", "Side", "Site", "Name", "YouTubeLink"];
const NUM_COLS    = COL_HEADERS.length; // 6

// ─── Sheet menu ────────────────────────────────────────────────
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("🚀 CS2 Tastic")
    .addItem("Configure Sheet (Fix Columns / IDs)", "fixHeaders")
    .addToUi();
}

/**
 * fixHeaders()
 * Guarantees the sheet has the correct 6-column structure.
 *
 * Handles these cases:
 *  A) Sheet has no ID column at all (col A = "Map")
 *     → insert blank col A, write headers, then assign IDs to all data rows.
 *  B) After inserting ID column an old ID like "ID_xxx" ended up in col B
 *     → move it back to col A and shift the rest left.
 *  C) Data row has empty col A with a Map name in col B
 *     → generate a fresh ID for col A.
 *  D) Col A is not empty but does not start with "ID_" (Map name in wrong col)
 *     → shift row right and prepend a new ID.
 */
function fixHeaders() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

  // --- 1. Ensure "ID" is in A1 ---
  const a1 = sheet.getRange(1, 1).getValue().toString().trim();
  if (a1 !== "ID") {
    sheet.insertColumnBefore(1);
  }

  // Write the canonical header row
  sheet.getRange(1, 1, 1, NUM_COLS).setValues([COL_HEADERS]);

  // --- 2. Fix data rows ---
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    SpreadsheetApp.getUi().alert("✅ Headers set. Sheet is empty — ready for data.");
    return;
  }

  // Read up to NUM_COLS+1 columns so we can detect if old data was shifted further right
  const readCols  = NUM_COLS + 1;
  const dataRange = sheet.getRange(2, 1, lastRow - 1, readCols);
  const values    = dataRange.getValues();
  let   fixed     = 0;

  for (let i = 0; i < values.length; i++) {
    const row  = values[i];
    const colA = (row[0] || "").toString().trim();
    const colB = (row[1] || "").toString().trim();

    // Completely empty row — skip
    if (!colA && !row.slice(1).some(c => c !== "")) continue;

    // Case B: colA empty, colB is an old ID that got pushed right after column insert
    if (!colA && colB.startsWith("ID_")) {
      values[i] = [colB, row[2], row[3], row[4], row[5], row[6] || ""];
      fixed++;
      continue;
    }

    // Case C: colA empty, colB is a normal Map name → generate new ID
    if (!colA && colB && !colB.startsWith("ID_")) {
      values[i][0] = "ID_" + Date.now() + "_" + i;
      fixed++;
      continue;
    }

    // Case D: colA is not empty but looks like a Map name (no ID prefix)
    if (colA && !colA.startsWith("ID_")) {
      const newId = "ID_" + Date.now() + "_" + i;
      values[i]   = [newId, row[0], row[1], row[2], row[3], row[4]];
      fixed++;
    }
  }

  // Write only the first NUM_COLS columns back
  if (fixed > 0) {
    const writeRange = sheet.getRange(2, 1, lastRow - 1, NUM_COLS);
    writeRange.setValues(values.map(r => r.slice(0, NUM_COLS)));
  }

  SpreadsheetApp.getUi().alert(
    fixed > 0
      ? "✅ Fixed " + fixed + " row(s). IDs are now in Column A."
      : "✅ Sheet structure is already correct. No changes needed."
  );
}

// ─── doGet — Read all rows ──────────────────────────────────────
function doGet(e) {
  const sheet   = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const allVals = sheet.getDataRange().getValues();

  if (allVals.length < 2) return jsonResponse([]);

  const headers = allVals[0].map(function(h) { return h.toString().trim(); });
  const items   = [];

  // Helper: read a named column from a row
  function getCol(row, colName) {
    const idx = headers.indexOf(colName);
    return idx >= 0 ? (row[idx] || "").toString().trim() : "";
  }

  for (let i = 1; i < allVals.length; i++) {
    const row  = allVals[i];
    const id   = getCol(row, "ID");
    const map  = getCol(row, "Map");
    const name = getCol(row, "Name");

    // Skip blank rows
    if (!map && !name) continue;

    // Skip rows where Map column still holds an ID string (run Configure Sheet to fix)
    if (map.startsWith("ID_")) continue;

    items.push({
      ID:          id,
      Map:         map,
      Side:        getCol(row, "Side"),
      Site:        getCol(row, "Site"),
      Name:        name,
      YouTubeLink: getCol(row, "YouTubeLink")
    });
  }

  return jsonResponse(items);
}

// ─── doPost — Write operations ─────────────────────────────────
function doPost(e) {
  var result = { success: false, message: "" };

  try {
    const params = JSON.parse(e.postData.contents);
    const key    = params.key;
    const action = params.action;
    const data   = params.data;

    if (key !== MASTER_KEY) throw new Error("Unauthorized");
    if (!action)            throw new Error("No action specified");

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

    if (action === "add") {
      const id = "ID_" + Date.now();
      sheet.appendRow([id, data.Map || "", data.Side || "", data.Site || "", data.Name || "", data.YouTubeLink || ""]);
      result = { success: true, id: id };

    } else if (action === "update") {
      const rowIdx = findRowById(sheet, data.ID);
      if (rowIdx === -1) throw new Error("Row not found: " + data.ID);
      sheet.getRange(rowIdx, 1, 1, NUM_COLS).setValues([[
        data.ID || "", data.Map || "", data.Side || "", data.Site || "", data.Name || "", data.YouTubeLink || ""
      ]]);
      result = { success: true };

    } else if (action === "delete") {
      const rowIdx = findRowById(sheet, data.ID);
      if (rowIdx === -1) throw new Error("Row not found: " + data.ID);
      sheet.deleteRow(rowIdx);
      result = { success: true };

    } else {
      throw new Error("Unknown action: " + action);
    }

  } catch (err) {
    result = { success: false, message: err.message };
  }

  return jsonResponse(result);
}

// ─── Helpers ───────────────────────────────────────────────────

/**
 * findRowById — searches column A for the given ID.
 * Returns 1-based row index, or -1 if not found.
 */
function findRowById(sheet, id) {
  if (!id) return -1;
  const target = id.toString().trim();
  const col    = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues();

  for (let i = 0; i < col.length; i++) {
    if (col[i][0].toString().trim() === target) return i + 1;
  }
  return -1;
}

/**
 * jsonResponse — wraps data in a JSON ContentService output.
 */
function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
