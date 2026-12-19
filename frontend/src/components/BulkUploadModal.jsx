
import { useState } from "react";
import * as XLSX from "xlsx";
import {
  X,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Download
} from "lucide-react";

const categoryMap = {
  sensors: "sensors",
  "industrial sensors": "sensors",
  bearings: "bearings",
  electrical: "electrical",
  "electrical components": "electrical",
  pneumatics: "pneumatics",
  belts: "belts",
  "belts & pulleys": "belts",
  seals: "seals",
  "seals & gaskets": "seals"
};

const normalize = value =>
  String(value ?? "").trim().toLowerCase();

const partKey = part =>
  `${normalize(part.brand)}|${normalize(part.partNumber)}`;

const specificationFields = [
  "type",
  "voltage",
  "outputType",
  "diameter",
  "sensingDistance",
  "switching",
  "mounting",
  "connection",
  "ipRating",
  "switchingFrequency"
];

export default function BulkUploadModal({
  onClose,
  onImport,
  existingParts = []
}) {
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const validRows = rows.filter(row => row.errors.length === 0);
  const invalidRows = rows.length - validRows.length;

  function downloadTemplate() {
    const data = [
      {
        name: "Inductive Proximity Sensor",
        brand: "Demo Brand",
        partNumber: "DEMO-001",
        category: "sensors",
        price: 850,
        quantity: 12,
        location: "Hingna MIDC, Nagpur",
        type: "Inductive",
        voltage: "12-24 V DC",
        outputType: "NPN",
        diameter: "M12",
        sensingDistance: "5 mm",
        switching: "NO",
        mounting: "Non-flush",
        connection: "3-wire cable",
        ipRating: "IP67",
        switchingFrequency: "500 Hz"
      }
    ];

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(data);

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Inventory"
    );

    XLSX.writeFile(
      workbook,
      "SpareLink_Inventory_Template.xlsx"
    );
  }

  async function handleFile(file) {
    if (!file) return;

    setError("");
    setRows([]);
    setFileName("");

    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setError("Please upload an Excel or CSV file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("File size must be below 5 MB.");
      return;
    }

    setLoading(true);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();

      const workbook = XLSX.read(buffer, {
        type: "array"
      });

      const worksheet =
        workbook.Sheets[workbook.SheetNames[0]];

      const rawRows = XLSX.utils.sheet_to_json(
        worksheet,
        { defval: "", raw: false }
      );

      if (!rawRows.length) {
        throw new Error("The spreadsheet is empty.");
      }

      if (rawRows.length > 1000) {
        throw new Error(
          "Please upload a maximum of 1000 rows at a time."
        );
      }

      const seen = new Set(existingParts.map(partKey));

      const parsed = rawRows.map((raw, index) => {
        const errors = [];
        const specifications = {};

        specificationFields.forEach(field => {
          if (String(raw[field] ?? "").trim()) {
            specifications[field] =
              String(raw[field]).trim();
          }
        });

        const part = {
          id: crypto.randomUUID(),
          name: String(raw.name ?? "").trim(),
          brand: String(raw.brand ?? "").trim(),
          partNumber: String(raw.partNumber ?? "").trim(),
          category: categoryMap[normalize(raw.category)] || "",
          price: Number(raw.price),
          quantity: Number(raw.quantity),
          seller: "Demo Seller",
          location: String(raw.location ?? "").trim(),
          distance: null,
          image: "",
          specifications
        };

        if (!part.name) errors.push("Missing name");
        if (!part.brand) errors.push("Missing brand");
        if (!part.partNumber) errors.push("Missing model");
        if (!part.category) errors.push("Invalid category");
        if (!part.location) errors.push("Missing location");

        if (
          !String(raw.price ?? "").trim() ||
          !Number.isFinite(part.price) ||
          part.price <= 0
        ) {
          errors.push("Invalid price");
        }

        if (
          !String(raw.quantity ?? "").trim() ||
          !Number.isInteger(part.quantity) ||
          part.quantity < 0
        ) {
          errors.push("Invalid quantity");
        }

        const key = partKey(part);

        if (
          part.brand &&
          part.partNumber &&
          seen.has(key)
        ) {
          errors.push("Duplicate part");
        }

        if (errors.length === 0) {
          seen.add(key);
        }

        return {
          rowNumber: index + 2,
          part,
          errors
        };
      });

      setRows(parsed);
    } catch (err) {
      setError(
        err.message || "Unable to read spreadsheet."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleImport() {
    if (!validRows.length) return;

    try {
      setError("");
      setLoading(true);

      await onImport(
        validRows.map(row => row.part)
      );

      onClose();
    } catch {
      setError("Import failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bulk inventory upload"
      className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-green-100 p-3 text-green-700">
            <FileSpreadsheet size={26} />
          </div>

          <div className="flex-1">
            <h2 className="text-2xl font-extrabold">
              Bulk Inventory Upload
            </h2>
            <p className="text-sm text-slate-500">
              Import multiple spare parts at once.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 hover:bg-slate-100"
          >
            <X />
          </button>
        </div>

        {/* Template */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-50 p-4">
          <div>
            <p className="font-semibold text-blue-900">
              Need a spreadsheet template?
            </p>
            <p className="text-sm text-blue-700">
              Use our template for correctly formatted inventory.
            </p>
          </div>

          <button
            onClick={downloadTemplate}
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-blue-600"
          >
            <Download size={17} />
            Download Template
          </button>
        </div>

        {/* Upload area */}
        <div
          onDragOver={event => event.preventDefault()}
          onDrop={event => {
            event.preventDefault();
            if (!loading) {
              handleFile(event.dataTransfer.files[0]);
            }
          }}
          className="mt-5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center"
        >
          <UploadCloud
            size={42}
            className="mx-auto text-blue-600"
          />

          <h3 className="mt-3 font-bold">
            Drag and drop your inventory file
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Excel or CSV · Maximum 5 MB
          </p>

          <label className="mt-4 inline-flex cursor-pointer rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700">
            Browse Files

            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={loading}
              className="hidden"
              onChange={event => {
                handleFile(event.target.files[0]);
                event.target.value = "";
              }}
            />
          </label>

          {fileName && (
            <p className="mt-3 break-all text-sm font-medium text-slate-700">
              {fileName}
            </p>
          )}
        </div>

        {loading && (
          <p className="mt-4 text-sm text-blue-600">
            Processing inventory...
          </p>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {/* Import statistics */}
        {rows.length > 0 && (
          <>
            <div className="mt-6 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-100 p-4">
                <p className="text-xs text-slate-500">
                  Total rows
                </p>
                <p className="text-2xl font-bold">
                  {rows.length}
                </p>
              </div>

              <div className="rounded-xl bg-green-50 p-4">
                <p className="text-xs text-green-700">
                  Valid parts
                </p>
                <p className="text-2xl font-bold text-green-700">
                  {validRows.length}
                </p>
              </div>

              <div className="rounded-xl bg-amber-50 p-4">
                <p className="text-xs text-amber-700">
                  Needs correction
                </p>
                <p className="text-2xl font-bold text-amber-700">
                  {invalidRows}
                </p>
              </div>
            </div>

            {/* Preview */}
            <h3 className="mb-3 mt-6 font-bold">
              Inventory Preview
            </h3>

            <div className="max-h-80 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-3">Row</th>
                    <th className="p-3">Spare Part</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">Stock</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {rows.map(row => (
                    <tr
                      key={row.part.id}
                      className="border-t border-slate-100"
                    >
                      <td className="p-3">
                        {row.rowNumber}
                      </td>

                      <td className="p-3">
                        <p className="font-semibold">
                          {row.part.name || "Unnamed part"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.part.partNumber}
                        </p>
                      </td>

                      <td className="p-3">
                        ₹{row.part.price}
                      </td>

                      <td className="p-3">
                        {row.part.quantity}
                      </td>

                      <td className="p-3">
                        {row.errors.length === 0 ? (
                          <span className="flex items-center gap-1 text-green-700">
                            <CheckCircle2 size={15} />
                            Valid
                          </span>
                        ) : (
                          <span className="flex items-start gap-1 text-xs text-amber-700">
                            <AlertTriangle
                              size={15}
                              className="shrink-0"
                            />
                            {row.errors.join(", ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              Invalid rows will be skipped. Correct them in
              your spreadsheet and upload again. Missing
              technical specifications require verification
              before compatibility approval.
            </p>

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-5 py-3 font-semibold"
              >
                Cancel
              </button>

              <button
                disabled={!validRows.length || loading}
                onClick={handleImport}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <UploadCloud size={18} />
                Import {validRows.length} Valid Parts
              </button>
            </div>
          </>
        )}

        <p className="mt-5 text-center text-xs text-slate-500">
          Demo mode · Imported inventory is stored locally
          after connecting to the seller dashboard.
        </p>
      </div>
    </div>
  );
}
